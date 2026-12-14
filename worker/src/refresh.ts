import { Buffer } from 'node:buffer';
import { banner } from './art.js';
import { playback, thumbnail } from './profile.js';
import type { Snapshot, Store } from './snapshot.js';

const heartbeat = 10 * 60_000;
// One credit per 100 seconds (864/day), plus 20 burst credits.
// Store this clock with the SVG so skipped writes cost nothing.
const interval = 100_000;
const burst = 20;

type Secrets = Record<
  'SPOTIFY_CLIENT_ID' | 'SPOTIFY_CLIENT_SECRET' | 'SPOTIFY_REFRESH_TOKEN',
  string
>;
export type Env = Secrets & { MUSIC: Store };
export function scheduler() {
  let token: string | undefined;
  let expires = 0;
  async function access(env: Secrets, request: typeof fetch) {
    if (token && Date.now() < expires) return token;
    const {
      SPOTIFY_CLIENT_ID: id,
      SPOTIFY_CLIENT_SECRET: secret,
      SPOTIFY_REFRESH_TOKEN: refresh_token,
    } = env;
    if (!id || !secret || !refresh_token) throw Error('Missing credentials');
    const response = await request('https://accounts.spotify.com/api/token', {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization:
          'Basic ' + Buffer.from(id + ':' + secret).toString('base64'),
      },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token }),
    });
    if (!response.ok) throw Error('Token unavailable');
    const result = (await response.json()) as {
      access_token?: string;
      expires_in: number;
    };
    if (!result.access_token) throw Error('Invalid response');
    token = result.access_token;
    expires = Date.now() + Math.max(0, result.expires_in - 90) * 1000;
    return token;
  }

  return async (env: Env, request = fetch) => {
    const previous = await env.MUSIC.get('current', {
      type: 'json',
      cacheTtl: 30,
    });
    const now = Date.now();
    if (previous?.retryAt && now < previous.retryAt) return;
    const writeClock = Math.max(previous?.writeClock ?? 0, now) + interval;
    const canWrite = writeClock <= now + burst * interval;
    // Reserve one extra write for rate-limit instructions. Repay it before
    // making another API call if Spotify has exhausted that reserve.
    if (!canWrite && previous?.retryAt) return;
    const recent = previous && now - previous.updated < heartbeat;
    let retryAt = 0;
    const spotify: typeof fetch = async (input, init) => {
      const response = await request(input, init);
      if (response.status === 429) {
        const seconds = Number(response.headers.get('Retry-After'));
        if (Number.isFinite(seconds) && seconds > 0)
          retryAt = Date.now() + seconds * 1000;
      }
      if (response.status === 401) token = undefined;
      return response;
    };
    let next: Snapshot;
    try {
      const track = await playback(
        await access(env, spotify),
        spotify,
        recent ? previous.track : undefined
      );
      if (!canWrite) return;
      // Reuse the JPEG already embedded in the snapshot, even across cold starts.
      const embedded =
        track?.image && previous?.track?.image === track.image
          ? previous.svg.match(
              /href="data:image\/jpeg;base64,([a-zA-Z0-9+/=]+)"/
            )?.[1]
          : undefined;
      const art = embedded
        ? Buffer.from(embedded, 'base64')
        : await thumbnail(track?.image, request).catch(() => undefined);
      next = {
        svg: banner(track, art),
        id: track?.id || '',
        updated: now,
        track: track ?? null,
        writeClock,
      };
    } catch {
      if (retryAt) {
        const last = previous ?? { svg: banner(), id: '', updated: 0 };
        await env.MUSIC.put(
          'current',
          JSON.stringify({ ...last, retryAt, writeClock })
        );
      }
      throw new Error('Spotify update unavailable');
    }
    if (
      recent &&
      previous.track !== undefined &&
      previous.id === next.id &&
      previous.svg === next.svg &&
      previous.track?.image === next.track?.image
    )
      return;
    await env.MUSIC.put('current', JSON.stringify(next));
  };
}
