const paper = '#f5f3eb',
  ink = '#151514',
  red = '#ff5125';
const repeat = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('\n');
function type(
  x: number,
  y: number,
  size: number,
  label: string,
  color = ink,
  extra = ''
) {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" ${extra}>${label}</text>`;
}
function svg(w: number, h: number, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial,Helvetica,sans-serif">
${body}
</svg>\n`;
}
export function cover() {
  return svg(
    300,
    300,
    `<rect width="300" height="300" fill="${ink}"/>
<circle cx="150" cy="119" r="93" fill="${red}"/>
 <g fill="none" stroke="${paper}" stroke-width="1.65">
 ${repeat(33, (i) => `<path d="M-5 ${75 + 3 * i} C70 ${75 + 3 * i} 94 ${-94 + i * 11} 150 ${106 + i}S230 ${170 - i * 6} 305 ${75 + 3 * i}"/>`)}
 </g>
${type(20, 269, 25, 'fabric0de', paper, 'font-weight="bold"')}
${type(280, 269, 14, 'STEREO', paper, 'text-anchor="end" font-family="monospace"')}`
  );
}
function xml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
function fitted(label: string, y: number, size: number, muted = false) {
  // Reserve enough room for wide letters and the ellipsis on narrow displays.
  let width = 0,
    result = '';
  const limit = muted ? 19 : 16;
  for (const c of label) {
    const units =
      c.codePointAt(0)! > 255 || /[MW@%]/.test(c)
        ? 1
        : /[A-Z]/.test(c)
          ? 0.75
          : /[il .,'!]/.test(c)
            ? 0.32
            : 0.6;
    if (width + units > limit) {
      result += '…';
      width += 1;
      break;
    }
    width += units;
    result += c;
  }
  return type(
    155,
    y,
    Math.min(size, Math.floor(405 / Math.max(1, width))),
    xml(result),
    muted ? '#59564f' : ink,
    muted ? '' : 'font-weight="bold" letter-spacing="-.6"'
  );
}
export type Track = {
  title: string;
  artist: string;
  id: string;
  image?: string;
  duration: number;
  playing: boolean;
  album?: string;
  year?: string;
};
export function albumLabel(t: Track) {
  return [t.album, t.year].filter(Boolean).join(' · ');
}
function displayAlbum(t: Track) {
  const full = albumLabel(t);
  if (!t.album) return full;
  const units = (text: string) =>
    Array.from(text).reduce((n, c) => n + (c.codePointAt(0)! > 255 ? 2 : 1), 0);
  if (units(full) <= 31) return full;
  const short = t.album.split(/: | \(| \[| - /)[0].trim();
  let name = '';
  for (const c of short) {
    if (units(name + c) > (t.year ? 22 : 29)) {
      name += '…';
      break;
    }
    name += c;
  }
  return [name, t.year].filter(Boolean).join(' · ');
}
function clock(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
export function banner(track?: Track) {
  const detail = track ? displayAlbum(track) : '';
  const title = track?.title ?? 'still becoming.';
  const artist = track?.artist ?? 'fabric0de';
  const status = !track
    ? 'SIDE A'
    : track.playing
      ? 'NOW PLAYING'
      : 'LAST PLAYED';
  const motion = track?.playing
    ? `<style>
@keyframes spin {to {transform:rotate(360deg)}}
@keyframes beat {to {transform:scaleY(.3)}}
.vinyl {animation:spin 10s linear infinite}
.level {transform-origin:0 219px;animation:beat .7s ease-in-out infinite alternate}
@media (prefers-reduced-motion:reduce){.vinyl,.level{animation:none}}
</style>`
    : '';
  const divider = repeat(52, (i) => {
    const envelope = Math.sin((Math.PI * i) / 51);
    const h =
      2 +
      Math.round(
        envelope * (4 + 8 * Math.sin(i * 0.41) ** 2 + 3 * Math.cos(i * 1.7))
      );
    const animation = track?.playing
      ? ` class="level" style="animation-delay:-${(i * 137) % 1400}ms"`
      : '';
    return `<path${animation} d="M${157 + i * 8} ${219 - h}v${2 * h}" stroke="${red}" stroke-width="4" stroke-linecap="round"/>`;
  });
  return svg(
    600,
    300,
    `<title>${status} — ${xml(title)} · ${xml(artist)}</title>
${motion}
<defs><linearGradient id="sheen" x2="1" y2=".55">
${[ink, '#494948', '#101010', '#202020', '#484846', ink].map((c, i) => `<stop offset="${i / 5}" stop-color="${c}"/>`).join('')}
</linearGradient></defs>
<rect width="600" height="300" fill="${paper}"/>
<g transform="translate(-15 150) scale(.91)"><g class="vinyl">
<circle r="148" fill="url(#sheen)" stroke="black" stroke-width="2"/>
${repeat(39, (i) => `<circle r="${52 + i * 2.4}" fill="none" stroke="white" opacity="${i % 8 === 0 ? 0.32 : 0.12}" stroke-width=".8"/>`)}
<circle r="49" fill="${red}"/><path d="M-42 0a42 42 0 0 1 84 0Z" fill="${paper}"/>
<circle r="39" stroke="${ink}" opacity=".6" fill="none"/><circle r="6" fill="${ink}"/></g></g>

<circle cx="162" cy="39" r="7" fill="${track?.playing ? red : paper}" stroke="${red}" stroke-width="3"/>
${type(180, 46, 20, status, ink, 'font-family="monospace" letter-spacing="1"')}
${type(567, 46, 22, 'fabric0de.fm', ink, 'font-weight="bold" font-style="italic" text-anchor="end" letter-spacing="-.8"')}
${fitted(title, detail ? 112 : 132, 56)}
${fitted(artist, detail ? 151 : 174, 31)}
${detail ? fitted(detail, 184, 25, true) : ''}
${divider}
${type(155, 274, 22, track ? 'Open in Spotify ↗' : 'STEREO', ink, 'font-weight="bold"')}
${type(567, 274, 22, track ? clock(track.duration) : 'F — 01', ink, 'text-anchor="end" font-family="monospace"')}`
  );
}
