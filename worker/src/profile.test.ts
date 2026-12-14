import { readFileSync } from 'node:fs';
const readme = readFileSync(
  new URL('../../README.md', import.meta.url),
  'utf8'
);
import test from 'node:test';
import assert from 'node:assert/strict';
import { playback, thumbnail } from './profile.js';
import { banner } from './art.js';
const song = {
  type: 'track',
  id: 'abc123',
  name: 'A & <B>',
  artists: [{ name: '가수' }],
  duration_ms: 179000,
  album: {
    name: 'B & C',
    release_date: '1997-09-16',
    images: [{ url: 'https://i.scdn.co/image/abcd' }],
  },
};
test('playing uses motion, escaped text, album metadata and cover URL', async () => {
  const track = await playback('fake', async (url) => {
    assert.match(String(url), /currently-playing$/);
    return Response.json({ is_playing: true, item: song, progress_ms: 65000 });
  });
  assert.match(banner(track), /2:59/);
  assert.match(banner(track), /animation:spin/);
  assert.match(banner(track), /prefers-reduced-motion/);
  assert.doesNotMatch(banner(track), /mailto:|@gmail/);
  const later = await playback('fake', async () =>
    Response.json({ is_playing: true, item: song, progress_ms: 95000 })
  );
  assert.ok(track);
  const edition = {
    ...track,
    album: 'Butterfly: 25th Anniversary Expanded Edition',
    year: '2022',
  };
  assert.match(banner(edition), /Butterfly.*2022/);
  assert.match(banner(edition), /25th Anniversary Expanded Edition/);
  assert.equal(banner(later), banner(track));
  assert.match(banner(track), /A &amp; &lt;B&gt;/);
  assert.equal(track.image, 'https://i.scdn.co/image/abcd');
  assert.equal(banner(track).match(/class="hub"/g)?.length, 2);
  assert.doesNotMatch(banner(track), /<B>/);
});
test('idle, paused or podcast playback shows the last song', async () => {
  for (const state of [
    null,
    { is_playing: false, item: song },
    { is_playing: true, item: { ...song, type: 'episode' } },
  ]) {
    const track = await playback('fake', async (url) =>
      String(url).includes('recently-played')
        ? Response.json({
            items: [{ track: song, played_at: '2026-12-12T16:30:00Z' }],
          })
        : state
          ? Response.json(state)
          : new Response(null, { status: 204 })
    );
    assert.equal(track?.playing, false);
    assert.match(banner(track), /LAST PLAYED/);
    assert.match(banner(track), /B .* C .* 1997/);
    assert.doesNotMatch(banner(track), /KST|2026-12-12/);
    assert.doesNotMatch(banner(track), /animation:spin|animation:beat/);
  }
});
test('empty history uses the standby cassette and API errors stop publication', async () => {
  const empty = await playback(
    'fake',
    async () => new Response(null, { status: 204 })
  );
  assert.match(banner(empty), /STANDBY/);
  await assert.rejects(
    playback('fake', async () => new Response(null, { status: 429 })),
    /429/
  );
});

test('developer intro survives a refresh and long titles retain accessible text', () => {
  const name = '긴 제목으로 테스트하는 음반의 아주 긴 이름과 특수문자 <&>';
  const track = {
    id: 'abc123',
    title: name,
    artist: '가수',
    playing: false,
    duration: 200000,
  };
  for (const state of [undefined, track, { ...track, playing: true }]) {
    assert.match(readme, /JungHyeon · Software Engineer/);
    assert.match(readme, /^<p>.*<\/p>\n$/);
    assert.doesNotMatch(readme + banner(state), /TypeScript|Rust/);
    assert.doesNotMatch(readme, /mailto:|github.com\//);
  }
  assert.match(banner(track), /…<\/text>/);
  assert.match(banner(track), /특수문자 &lt;&amp;&gt;/);
});

test('only a bounded Spotify JPEG can be included in the cassette', async () => {
  const url = 'https://i.scdn.co/image/abcd';
  assert.equal(
    await thumbnail('https://example.org/image/abcd', async () => {
      throw Error('unexpected request');
    }),
    undefined
  );
  assert.equal(await thumbnail(undefined), undefined);
  const jpeg = new Uint8Array([255, 216, 255, 217]);
  const headers = { 'content-type': 'image/jpeg' };
  const art = await thumbnail(url, async (input, init) => {
    assert.equal(input, url);
    assert.equal(init?.headers, undefined);
    assert.equal(init?.redirect, 'manual');
    return new Response(jpeg, { headers });
  });
  assert.match(banner(undefined, art), /data:image\/jpeg;base64,\/9j\/2Q==/);
  await assert.rejects(
    thumbnail(url, async () => new Response('<svg/>', { headers })),
    /Invalid/
  );
  await assert.rejects(
    thumbnail(
      url,
      async () => new Response(new Uint8Array(1048577), { headers })
    ),
    /too large/
  );
});

test('the README uses fixed Worker URLs with no song history', () => {
  const base = 'https://music.sasoo.dev/fabric0de-fm';
  assert.ok(readme.includes('href="' + base + '/play"'));
  assert.ok(readme.includes('src="' + base + '/cassette.svg"'));
  assert.doesNotMatch(readme, /assets\/cassette|open\.spotify|SPOTIFY_/);
});
