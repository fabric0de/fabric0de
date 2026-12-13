import { Buffer } from 'node:buffer';
import { banner } from './art.js';
import { playback, thumbnail } from './profile.js';

type Secrets = Record<
  'SPOTIFY_CLIENT_ID' | 'SPOTIFY_CLIENT_SECRET' | 'SPOTIFY_REFRESH_TOKEN',
  string
>;
type EdgeCache = {
  match(key: string): Promise<Response | undefined>;
  put(key: string, value: Response): Promise<void>;
};
declare const caches: { default: EdgeCache };
const fallback = 'https://open.spotify.com/';
const delay = 60;
const headers = {
  'Content-Type': 'image/svg+xml; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'public, max-age=60, must-revalidate',
};

export function player() {
  // Only a short-lived access token lives in isolate memory. Never cache credentials in the public response.
  let token: string | undefined;
  let expires = 0;
  let retryAt = 0;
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
  return async (
    req: Request,
    env: Secrets,
    cache: EdgeCache,
    request = fetch
  ): Promise<Response> => {
    const { origin, pathname } = new URL(req.url);
    if (pathname != '/cassette.svg' && pathname != '/play')
      return new Response('Not found', { status: 404 });
    if (!['GET', 'HEAD'].includes(req.method))
      return new Response(null, {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    const key = origin + '/cassette-v1';
    const redirect = pathname === '/play';
    let card = await cache.match(key).catch(() => undefined);
    if (!card && Date.now() >= retryAt) {
      try {
        const track = await playback(await access(env, request), request);
        const art = await thumbnail(track?.image, request).catch(
          () => undefined
        );
        card = new Response(banner(track, art), {
          headers: { ...headers, 'X-Track': track?.id || '' },
        });
        await cache.put(key, card.clone()).catch(() => {});
      } catch {
        token = undefined;
        retryAt = Date.now() + delay * 1000;
        console.warn(JSON.stringify({ event: 'spotify_unavailable' }));
      }
    }
    const id = card?.headers.get('X-Track');
    if (redirect) {
      return new Response(null, {
        status: 302,
        headers: {
          Location:
            id && /^[a-z0-9]+$/i.test(id) ? fallback + 'track/' + id : fallback,
          'Cache-Control': 'no-store',
        },
      });
    }
    return new Response(
      req.method === 'HEAD' ? null : (card?.body ?? banner()),
      { headers: card ? headers : { ...headers, 'Cache-Control': 'no-store' } }
    );
  };
}
const serve = player();
export default {
  fetch(req: Request, env: Secrets) {
    return serve(req, env, caches.default);
  },
};
