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
const base = 'https://music.sasoo.dev/fabric0de-fm';
const delay = 60;
const security = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
};
const headers = {
  'Content-Type': 'image/svg+xml; charset=utf-8',
  ...security,
  'Cache-Control': 'public, max-age=60, must-revalidate',
};

export function player() {
  // Only a short-lived access token lives in isolate memory. Never cache credentials in the public response.
  let token: string | undefined;
  let expires = 0;
  let retryAt = 0;
  // Share only the public, fully rendered data, never a response stream.
  let pending: Promise<{ svg: string; id: string } | undefined> | undefined;
  async function refresh(
    env: Secrets,
    request: typeof fetch,
    cache: EdgeCache,
    key: string
  ) {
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
    try {
      const track = await playback(await access(env, spotify), spotify);
      const art = await thumbnail(track?.image, request).catch(() => undefined);
      const result = { svg: banner(track, art), id: track?.id || '' };
      await cache
        .put(
          key,
          new Response(result.svg, {
            headers: { ...headers, 'X-Track': result.id },
          })
        )
        .catch(() => {
          console.warn(JSON.stringify({ event: 'cache_write_failed' }));
          retryAt = Date.now() + delay * 1000;
        });
      return result;
    } catch {
      retryAt = Math.max(retryAt, Date.now() + delay * 1000);
      console.warn(JSON.stringify({ event: 'spotify_unavailable' }));
      return undefined;
    }
  }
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
    const url = new URL(req.url);
    const pathname =
      url.href === base + '/play'
        ? '/play'
        : url.href === base + '/cassette.svg'
          ? '/cassette.svg'
          : '';
    if (pathname != '/cassette.svg' && pathname != '/play')
      return new Response('Not found', { status: 404 });
    if (!['GET', 'HEAD'].includes(req.method))
      return new Response(null, {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    const key = base + '/cassette-v2';
    const redirect = pathname === '/play';
    const card = await cache.match(key).catch(() => undefined);
    let fresh;
    if (!card && Date.now() >= retryAt) {
      pending ??= refresh(env, request, cache, key).finally(() => {
        pending = undefined;
      });
      fresh = await pending;
    }
    const id = card?.headers.get('X-Track') ?? fresh?.id;
    if (redirect) {
      return new Response(null, {
        status: 302,
        headers: {
          ...security,
          Location:
            id && /^[a-z0-9]+$/i.test(id) ? fallback + 'track/' + id : fallback,
          'Cache-Control': 'no-store',
        },
      });
    }
    return new Response(
      req.method === 'HEAD' ? null : (card?.body ?? fresh?.svg ?? banner()),
      {
        headers:
          card || fresh ? headers : { ...headers, 'Cache-Control': 'no-store' },
      }
    );
  };
}
const serve = player();
export default {
  fetch(req: Request, env: Secrets) {
    return serve(req, env, caches.default);
  },
};
