import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
import { scheduler } from './refresh.js';
import type { Snapshot } from './snapshot.js';

function setup() {
  let data: Snapshot | null = null;
  let reads = 0,
    writes = 0;
  const env = {
    SPOTIFY_CLIENT_ID: 'fakeid',
    SPOTIFY_CLIENT_SECRET: 'fakesecret',
    SPOTIFY_REFRESH_TOKEN: 'fakerefresh',
    MUSIC: {
      async get() {
        reads++;
        return data;
      },
      async put(key: string, value: string) {
        assert.equal(key, 'current');
        writes++;
        data = JSON.parse(value);
      },
    },
  };
  const read = (path = 'cassette.svg', method = 'GET') =>
    worker.fetch(
      new Request('https://music.sasoo.dev/fabric0de-fm/' + path, { method }),
      env
    );
  return { env, read, counts: () => [reads, writes] };
}
test('only scheduled refresh calls Spotify. Public reads use the same snapshot', async (t) => {
  const { env, read, counts } = setup();
  let auth = 0,
    songs = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.includes('/api/token')) {
      auth++;
      assert.equal(init.method, 'POST');
      return Response.json({ access_token: 'fakeaccess', expires_in: 3600 });
    }
    songs++;
    assert.equal(
      new Headers(init.headers).get('authorization'),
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
  });
  assert.match(await (await read()).text(), /STANDBY/);
  assert.deepEqual([auth, songs], [0, 0]);
  await worker.scheduled({}, env);
  const cards = await Promise.all(Array.from({ length: 5 }, () => read()));
  for (const card of cards) {
    assert.match(
      card.headers.get('content-security-policy')!,
      /default-src 'none'/
    );
    assert.equal(card.headers.get('X-Track'), null);
    assert.match(card.headers.get('cache-control')!, /max-age=30/);
    const svg = await card.text();
    assert.match(svg, /NOW PLAYING/);
    assert.doesNotMatch(svg, /fake(access|refresh|secret)/);
  }
  const link = await read('play');
  assert.equal(link.status, 302);
  assert.equal(
    link.headers.get('location'),
    'https://open.spotify.com/track/abc123'
  );
  assert.equal(await (await read('cassette.svg', 'HEAD')).text(), '');
  assert.deepEqual([auth, songs, counts()[1]], [1, 1, 1]);
  await worker.scheduled({}, env);
  assert.deepEqual([auth, songs, counts()[1]], [1, 2, 1]);
});
test('unrecognized requests cannot read KV or trigger a refresh', async () => {
  const { read, counts, env } = setup();
  for (const path of ['', 'refresh', 'play?url=x', 'cassette.svg?x=1'])
    assert.equal((await read(path)).status, 404);
  assert.equal(
    (
      await worker.fetch(
        new Request('https://example.org/fabric0de-fm/play'),
        env
      )
    ).status,
    404
  );
  assert.equal((await read('play', 'POST')).status, 405);
  assert.deepEqual(counts(), [0, 0]);
});
test('rate limit cooldown survives cold starts, keeps last card and expires stale data', async (t) => {
  let now = 10000000;
  t.mock.method(Date, 'now', () => now);
  const { env, read } = setup();
  await env.MUSIC.put(
    'current',
    JSON.stringify({ id: 'abc', svg: '<svg />', updated: now })
  );
  let calls = 0;
  const api: typeof fetch = async () => {
    calls++;
    return new Response('private error', {
      status: 429,
      headers: { 'Retry-After': '300' },
    });
  };
  await assert.rejects(scheduler()(env, api), /unavailable/);
  now += 120000;
  await scheduler()(env, api);
  assert.equal(calls, 1);
  assert.equal(await (await read()).text(), '<svg />');
  now += 190000;
  await assert.rejects(scheduler()(env, api));
  assert.equal(calls, 2);
  now += 1800000;
  assert.match(await (await read()).text(), /STANDBY/);
  assert.equal(
    (await read('play')).headers.get('location'),
    'https://open.spotify.com/'
  );
});
test('KV outages degrade to standby without accessing Spotify', async () => {
  const { env, read } = setup();
  env.MUSIC.get = async () => {
    throw Error('offline');
  };
  assert.match(await (await read()).text(), /STANDBY/);
  assert.equal(
    (await read('play')).headers.get('location'),
    'https://open.spotify.com/'
  );
});

function spotifyMock() {
  const stats = { current: 0, history: 0, images: 0 };
  const state = { id: 'id1', playing: true, album: 'abc' };
  const api: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/api/token'))
      return Response.json({ access_token: 'fakeaccess', expires_in: 3600 });
    if (url.startsWith('https://i.scdn.co/')) {
      stats.images++;
      return new Response(new Uint8Array([255, 216, 255, 217]), {
        headers: { 'Content-Type': 'image/jpeg' },
      });
    }
    const track = {
      id: state.id,
      name: state.id,
      artists: [{ name: 'artist' }],
      duration_ms: 160000,
      album: { images: [{ url: 'https://i.scdn.co/image/' + state.album }] },
    };
    if (url.includes('currently-playing')) {
      stats.current++;
      return state.playing
        ? Response.json({ is_playing: true, item: track })
        : new Response(null, { status: 204 });
    }
    assert.match(url, /recently-played/);
    stats.history++;
    return Response.json({ items: [{ track }] });
  };
  return { stats, state, api };
}
test('one-minute polling detects transitions and reuses covers across cold starts', async (t) => {
  const { env, read, counts } = setup();
  const { stats, state, api } = spotifyMock();
  let now = 10_000_000;
  t.mock.method(Date, 'now', () => now);
  const tick = async () => {
    await scheduler()(env, api);
    now += 60_000;
  };
  await tick();
  await tick();
  assert.equal(counts()[1], 1);
  state.id = 'id2';
  await tick();
  assert.match(await (await read()).text(), /id2/);
  state.playing = false;
  await tick();
  assert.match(await (await read()).text(), /LAST PLAYED/);
  assert.equal(counts()[1], 3);
  for (let n = 0; n < 9; n++) await tick();
  assert.equal(stats.history, 1);
  assert.equal(counts()[1], 3);
  await tick();
  assert.equal(stats.history, 2);
  assert.equal(counts()[1], 4);
  assert.equal(stats.images, 1);
  state.playing = true;
  state.album = 'def';
  await tick();
  assert.equal(stats.images, 2);
  assert.equal(stats.current, 15);
  assert.match(await (await read()).text(), /NOW PLAYING/);
});
test('a full day of minute-by-minute changes stays below the KV write budget', async (t) => {
  const { env, counts } = setup();
  const { stats, state, api } = spotifyMock();
  let now = 10_000_000;
  t.mock.method(Date, 'now', () => now);
  const refresh = scheduler();
  for (let minute = 0; minute < 1440; minute++) {
    state.id = 'id' + minute;
    await refresh(env, api);
    now += 60000;
  }
  assert.equal(stats.current, 1440);
  assert.equal(counts()[1], 883);
  assert.equal(stats.images, 1);
});
test('idle day still checks for playback every minute, with ten-minute heartbeats', async (t) => {
  const { env, counts } = setup();
  const { stats, state, api } = spotifyMock();
  state.playing = false;
  let now = 10_000_000;
  t.mock.method(Date, 'now', () => now);
  const refresh = scheduler();
  for (let i = 0; i < 1440; i++) {
    await refresh(env, api);
    now += 60_000;
  }
  assert.deepEqual(stats, { current: 1440, history: 144, images: 1 });
  assert.equal(counts()[1], 144);
});
