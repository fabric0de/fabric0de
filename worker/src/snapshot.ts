import { banner, type Track } from './art.js';
export type Snapshot = {
  svg: string;
  id: string;
  updated: number;
  retryAt?: number;
  track?: Track | null;
  writeClock?: number;
};
export type Store = {
  get(
    key: string,
    options: { type: 'json'; cacheTtl: number }
  ): Promise<Snapshot | null>;
  put(key: string, value: string): Promise<void>;
};
const fallback = 'https://open.spotify.com/';
const base = 'https://music.sasoo.dev/fabric0de-fm';

const security = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
};
const headers = {
  'Content-Type': 'image/svg+xml; charset=utf-8',
  ...security,
  'Cache-Control': 'public, max-age=30, must-revalidate',
};

export async function serve(
  req: Request,
  store: Pick<Store, 'get'>
): Promise<Response> {
  const play = req.url === base + '/play';
  if (!play && req.url !== base + '/cassette.svg')
    return new Response('Not found', { status: 404 });
  if (!['GET', 'HEAD'].includes(req.method))
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  const data = await store
    .get('current', { type: 'json', cacheTtl: 30 })
    .catch(() => null);
  const card =
    data &&
    Date.now() - data.updated < 30 * 60 * 1000 &&
    typeof data.svg === 'string' &&
    data.svg.startsWith('<svg ')
      ? data
      : null;
  if (play) {
    const id = card?.id;
    return new Response(null, {
      status: 302,
      headers: {
        ...security,
        Location:
          typeof id === 'string' && /^[a-z0-9]+$/i.test(id)
            ? fallback + 'track/' + id
            : fallback,
        'Cache-Control': 'no-store',
      },
    });
  }
  return new Response(req.method === 'HEAD' ? null : (card?.svg ?? banner()), {
    headers: card ? headers : { ...headers, 'Cache-Control': 'no-store' },
  });
}
