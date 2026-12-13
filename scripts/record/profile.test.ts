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
  album: { images: [{ url: 'https://i.scdn.co/image/abcd' }] },
};
test('playing uses live progress, escaped text, album art and a Spotify link', async () => {
  const track = await playback('fake', async (url) => {
    assert.match(String(url), /currently-playing$/);
    return Response.json({ is_playing: true, item: song, progress_ms: 65000 });
  });
  assert.match(banner(track), /1:05 \/ 2:59/);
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
    assert.equal(track?.at, '12-13 01:30 KST');
    assert.equal(track?.progress, null);
  }
});
test('empty history uses the original sleeve and API errors stop publication', async () => {
  const empty = await playback(
    'fake',
    async () => new Response(null, { status: 204 })
  );
  assert.match(profile(empty), /cover.svg/);
  assert.doesNotMatch(profile(empty), /Spotify|repos|records|BIT/i);
  await assert.rejects(
    playback('fake', async () => new Response(null, { status: 429 })),
    /429/
  );
});
