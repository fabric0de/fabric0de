import {
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { banner } from './art.js';
import { profile, playback, thumbnail, cassettePath } from './profile.js';

async function spotify() {
  const {
    SPOTIFY_CLIENT_ID: id,
    SPOTIFY_CLIENT_SECRET: secret,
    SPOTIFY_REFRESH_TOKEN: refresh_token,
  } = process.env;
  if (!id || !secret || !refresh_token) return;
  const auth = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization:
        'Basic ' + Buffer.from(id + ':' + secret).toString('base64'),
    },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token }),
  });
  if (!auth.ok) throw Error('Spotify authorization failed');
  const token = await auth.json();
  if (
    !token ||
    typeof token !== 'object' ||
    !('access_token' in token) ||
    typeof token.access_token !== 'string'
  )
    throw Error('Invalid Spotify token');
  return playback(token.access_token);
}
const track = await spotify();
const artwork = await thumbnail(track?.image);
const svg = banner(track, artwork);
// Retain the previous image for readers with a cached README.
const previous = readFileSync('README.md', 'utf8').match(
  /assets\/cassette\/[a-f0-9]{16}\.svg/
)?.[0];
const current = cassettePath(svg);
mkdirSync('assets/cassette', { recursive: true });
writeFileSync(current, svg);
writeFileSync('README.md', profile(track, svg));

if (current !== previous) {
  for (const name of readdirSync('assets/cassette')) {
    const path = 'assets/cassette/' + name;
    if (
      /^[a-f0-9]{16}\.svg$/.test(name) &&
      path !== current &&
      path !== previous
    )
      unlinkSync(path);
  }
}
