import test from 'node:test';
import assert from 'node:assert/strict';
import { player } from './worker.js';

const env = {
  SPOTIFY_CLIENT_ID: 'fakeid',
  SPOTIFY_CLIENT_SECRET: 'fakesecret',
  SPOTIFY_REFRESH_TOKEN: 'fakerefresh',
};
function edge() {
  const entries = new Map<string, Response>();
  return {
    match: async (k: string) => entries.get(k)?.clone(),
    put: async (k: string, v: Response) => {
      entries.set(k, v);
    },
    clear: () => entries.clear(),
  };
}
const req = (path: string, method = 'GET') =>
  new Request('https://example.org/' + path, { method });
test('a single cached cassette serves both endpoints and reuses the access token', async () => {
  const serve = player(),
    cache = edge();
  let logins = 0,
    lookups = 0;
  const api: typeof fetch = async (url, options) => {
    if (String(url).includes('/api/token')) {
      logins++;
      assert.equal(options?.method, 'POST');
      return Response.json({ access_token: 'fakeaccess', expires_in: 3600 });
    }
    lookups++;
    assert.equal(
      new Headers(options?.headers).get('authorization'),
      'Bearer fakeaccess'
    );
    return Response.json({
      is_playing: true,
      item: {
        name: 'Song',
        artists: [{ name: 'Artist' }],
        id: 'abc123',
        duration_ms: 120000,
      },
    });
  };
  const card = await serve(req('cassette.svg'), env, cache, api);
  assert.match(card.headers.get('cache-control')!, /max-age=60/);
  assert.equal(card.headers.get('X-Track'), null);
  const svg = await card.text();
  assert.match(svg, /NOW PLAYING/);
  assert.doesNotMatch(svg, /fake(access|refresh|secret)/);
  const link = await serve(
    req('play?url=https://example.com'),
    env,
    cache,
    api
  );
  assert.equal(link.status, 302);
  assert.equal(
    link.headers.get('location'),
    'https://open.spotify.com/track/abc123'
  );
  assert.equal(
    await (
      await serve(req('cassette.svg?x=1', 'HEAD'), env, cache, api)
    ).text(),
    ''
  );
  assert.equal(lookups, 1);
  cache.clear();
  await serve(req('cassette.svg'), env, cache, api);
  assert.equal(lookups, 2);
  assert.equal(logins, 1);
});
test('unknown paths and invalid methods never call Spotify, failures back off', async () => {
  const serve = player(),
    cache = edge();
  let calls = 0;
  const api: typeof fetch = async () => {
    calls++;
    return new Response('private error', { status: 429 });
  };
  assert.equal((await serve(req(''), env, cache, api)).status, 404);
  assert.equal((await serve(req('play', 'POST'), env, cache, api)).status, 405);
  assert.equal(calls, 0);
  const card = await serve(req('cassette.svg'), env, cache, api);
  assert.equal(card.headers.get('cache-control'), 'no-store');
  assert.match(await card.text(), /STANDBY/);
  assert.equal(
    (await serve(req('play'), env, cache, api)).headers.get('location'),
    'https://open.spotify.com/'
  );
  assert.equal(calls, 1);
});
