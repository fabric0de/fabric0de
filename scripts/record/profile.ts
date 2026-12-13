import { albumLabel, type Track } from './art.js';
type Song = {
  type?: string;
  id: string;
  name: string;
  artists: { name: string }[];
  album?: { name?: string; release_date?: string; images?: { url: string }[] };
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
    image: t.album?.images?.find((i) =>
      /^https:\/\/i\.scdn\.co\/image\/[\da-z]+$/i.test(i.url)
    )?.url,
  };
}
export function profile(t?: Track) {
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
  const player = `<img width="33%" src="${t?.image ?? './assets/cover.svg'}" alt=""><img width="66%" src="./assets/album.svg" alt="${alt}">`;
  return `<p>${t ? `<a href="https://open.spotify.com/track/${t.id}">${player}</a>` : player}</p>

**JungHyeon** &nbsp; / &nbsp; Software Engineer<br>
I build editor extensions and Git clients with \`TypeScript\` and \`Rust\`.
`;
}
