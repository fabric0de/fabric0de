import test from 'node:test';
import assert from 'node:assert/strict';
import { playback, profile } from './profile.js';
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
test('playing uses motion, escaped text, album art and a Spotify link', async () => {
  const track = await playback('fake', async (url) => {
    assert.match(String(url), /currently-playing$/);
    return Response.json({ is_playing: true, item: song, progress_ms: 65000 });
  });
  assert.match(banner(track), /2:59/);
  assert.match(banner(track), /animation:spin/);
  assert.match(banner(track), /prefers-reduced-motion/);
  assert.doesNotMatch(profile(track), /mailto:|@gmail/);
  const later = await playback('fake', async () =>
    Response.json({ is_playing: true, item: song, progress_ms: 95000 })
  );
  assert.ok(track);
  const edition = {
    ...track,
    album: 'Butterfly: 25th Anniversary Expanded Edition',
    year: '2022',
  };
  assert.match(banner(edition), /Butterfly · 2022/);
  assert.match(profile(edition), /25th Anniversary Expanded Edition/);
  assert.equal(banner(later), banner(track));
  assert.equal(profile(later), profile(track));
  assert.match(banner(track), /A &amp; &lt;B&gt;/);
  assert.match(profile(track), /open.spotify.com\/track\/abc123/);
  assert.match(profile(track), /i.scdn.co\/image\/abcd/);
  assert.doesNotMatch(profile(track), /<B>/);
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
    assert.match(banner(track), /B &amp; C · 1997/);
    assert.doesNotMatch(banner(track) + profile(track), /KST|2026-12-12/);
    assert.doesNotMatch(banner(track), /animation:spin|animation:beat/);
  }
});
test('empty history uses the original sleeve and API errors stop publication', async () => {
  const empty = await playback(
    'fake',
    async () => new Response(null, { status: 204 })
  );
  assert.match(profile(empty), /cover.svg/);
  assert.doesNotMatch(profile(empty), /Spotify|repos|records|BIT|mailto:/i);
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
    assert.match(profile(state), /Software Engineer[\s\S]*TypeScript.*Rust/);
    assert.doesNotMatch(profile(state), /mailto:|github.com\//);
  }
  assert.match(banner(track), /…<\/text>/);
  assert.match(banner(track), /특수문자 &lt;&amp;&gt;/);
  assert.match(profile(track), /Last played on Spotify/);
  assert.match(profile({ ...track, playing: true }), /Now playing on Spotify/);
});
