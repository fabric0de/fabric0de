import { createHash } from 'node:crypto';
import { albumLabel, type Track } from './art.js';
type Song = {
  type?: string;
  id: string;
  name: string;
  artists: { name: string }[];
  album?: {
    name?: string;
    release_date?: string;
    images?: { url: string; width?: number }[];
  };
  duration_ms: number;
};
type Playback = {
  is_playing: boolean;
  item?: Song;
  items?: { track: Song; played_at: string }[];
};
function valid(t?: Song): t is Song {
  return (
    !!t &&
    (!t.type || t.type === 'track') &&
    typeof t.id === 'string' &&
    /^[a-zA-Z0-9]+$/.test(t.id) &&
    !!t.name &&
    !!t.artists?.length &&
    Number.isFinite(t.duration_ms) &&
    t.duration_ms > 0
  );
}
export async function playback(
  token: string,
  request = fetch
): Promise<Track | undefined> {
  async function get(path: string): Promise<Playback> {
    const response = await request(
      'https://api.spotify.com/v1/me/player/' + path,
      {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!response.ok) throw Error('Spotify playback ' + response.status);
    return response.status === 204
      ? ({} as Playback)
      : ((await response.json()) as Playback);
  }
  const current = await get('currently-playing');
  const playing = current.is_playing === true && valid(current.item);
  const last = playing
    ? undefined
    : (await get('recently-played?limit=1')).items?.[0];
  const t = playing ? current.item : last?.track;
  if (!valid(t)) return;
  const year = t.album?.release_date?.match(/^\d{4}/)?.[0];
  const album = t.album?.name?.trim();
  return {
    id: t.id,
    title: t.name,
    artist: t.artists.map((a) => a.name).join(', '),
    duration: t.duration_ms,
    playing,
    album,
    year,
    image: t.album?.images
      ?.filter((i) => allowed(i.url))
      .sort(
        (a, b) =>
          Math.abs((a.width ?? 640) - 180) - Math.abs((b.width ?? 640) - 180)
      )[0]?.url,
  };
}
const allowed = (url: string) =>
  /^https:\/\/i\.scdn\.co\/image\/[a-z0-9]+$/i.test(url);

// The cassette is served as a single image, so its thumbnail must be self-contained.
export async function thumbnail(url?: string, request = fetch) {
  if (!url || !allowed(url)) return;
  const response = await request(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (
    !response.ok ||
    !response.body ||
    response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg'
  )
    throw Error('Spotify cover unavailable');
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 1024 * 1024) throw Error('Spotify cover too large');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
    throw Error('Invalid Spotify cover');
  return bytes;
}

export function cassettePath(svg: string) {
  const version = createHash('sha256').update(svg).digest('hex').slice(0, 16);
  return `assets/cassette/${version}.svg`;
}

export function profile(t?: Track, svg = '') {
  const alt = t
    ? [
        t.playing ? 'Now playing on Spotify' : 'Last played on Spotify',
        t.title,
        t.artist,
        albumLabel(t),
      ]
        .filter(Boolean)
        .join(' · ')
        .replace(/[^\p{L}\p{N} .,–—-]/gu, (c) => '&#' + c.codePointAt(0) + ';')
    : 'still becoming. — fabric0de';
  const player = `<img width="100%" src="./${cassettePath(svg)}" alt="JungHyeon · Software Engineer · ${alt}">`;
  return `<p>${t ? `<a href="https://open.spotify.com/track/${t.id}">${player}</a>` : player}</p>\n`;
}
