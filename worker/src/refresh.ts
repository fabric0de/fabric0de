import { Buffer } from 'node:buffer';
import { banner } from './art.js';
import { playback, thumbnail } from './profile.js';

type Secrets = Record<
  'SPOTIFY_CLIENT_ID' | 'SPOTIFY_CLIENT_SECRET' | 'SPOTIFY_REFRESH_TOKEN',
  string
>;
import type { Snapshot, Store } from './snapshot.js';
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
    const previous = await env.MUSIC.get('current', 'json');
    if (previous?.retryAt && Date.now() < previous.retryAt) return;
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
      const track = await playback(await access(env, spotify), spotify);
      const art = await thumbnail(track?.image, request).catch(() => undefined);
      next = {
        svg: banner(track, art),
        id: track?.id || '',
        updated: Date.now(),
      };
    } catch {
      if (retryAt) {
        const last = previous ?? { svg: banner(), id: '', updated: 0 };
        await env.MUSIC.put('current', JSON.stringify({ ...last, retryAt }));
      }
      throw new Error('Spotify update unavailable');
    }
    await env.MUSIC.put('current', JSON.stringify(next));
  };
}
