import { Buffer } from 'node:buffer';
const repeat = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('\n');
function xml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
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

function line(value: string, y: number, size: number, bold: boolean) {
  let text = '',
    width = 0;
  for (const c of value) {
    const units =
      c.codePointAt(0)! > 255 || /[WM@%]/.test(c)
        ? 1
        : /[A-Z]/.test(c)
          ? 0.76
          : /[il .,'!]/.test(c)
            ? 0.35
            : 0.62;
    if (width + units > 20) {
      text += '…';
      width++;
      break;
    }
    text += c;
    width += units;
  }
  const px = Math.min(size, Math.floor(445 / Math.max(width, 1)));
  return `<text x="185" y="${y}" font-size="${px}" ${bold ? 'font-weight="bold" letter-spacing="-1"' : ''}>${xml(text)}</text>`;
}

export function banner(track?: Track, artwork?: Uint8Array) {
  const title = track?.title ?? 'still becoming.';
  const artist = track?.artist ?? 'fabric0de.fm';
  const status = !track
    ? 'STANDBY'
    : track.playing
      ? 'NOW PLAYING'
      : 'LAST PLAYED';
  const seconds = Math.floor((track?.duration ?? 0) / 1000);
  const duration = track
    ? [Math.floor(seconds / 60), seconds % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')
    : '--:--';
  const motion = track?.playing
    ? `<style>
@keyframes spin{to{transform:rotate(360deg)}}
.hub{animation:spin 5s linear infinite}
@media(prefers-reduced-motion:reduce){.hub{animation:none}}
</style>`
    : '';
  const thumbnail = artwork
    ? `<image x="74" y="270" width="92" height="92" href="data:image/jpeg;base64,${Buffer.from(artwork).toString('base64')}"/>`
    : `<g transform="translate(74 270)"><rect width="92" height="92" rx="4" fill="#351e82"/><circle cx="46" cy="46" r="32" fill="#b6a0f7"/><circle cx="46" cy="46" r="18" fill="#221f31"/><circle cx="46" cy="46" r="5" fill="#eee9fc"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 468" width="900" height="468" font-family="Helvetica,Arial,sans-serif">
<title>JungHyeon · Software Engineer — ${status} · ${xml(title)} · ${xml(artist)}</title>
<desc>${track ? xml(albumLabel(track)) : 'still becoming.'}</desc>
${motion}
<rect width="900" height="468" rx="25" fill="#23212d"/>
<rect x="9" y="9" width="882" height="450" rx="19" fill="none" stroke="#5a5667" stroke-width="2"/>
<g transform="translate(28 28) rotate(35)"><circle r="9" fill="#8c8896"/>
<path d="M-6 0h12M0 -6v12" stroke="#262430" stroke-width="3"/></g><g transform="translate(872 28) rotate(35)"><circle r="9" fill="#8c8896"/>
<path d="M-6 0h12M0 -6v12" stroke="#262430" stroke-width="3"/></g><g transform="translate(28 440) rotate(35)"><circle r="9" fill="#8c8896"/>
<path d="M-6 0h12M0 -6v12" stroke="#262430" stroke-width="3"/></g><g transform="translate(872 440) rotate(35)"><circle r="9" fill="#8c8896"/>
<path d="M-6 0h12M0 -6v12" stroke="#262430" stroke-width="3"/></g>
<rect x="51" y="27" width="798" height="355" rx="14" fill="#eee9fc"/>
<g fill="#221f31">
<rect x="74" y="48" width="52" height="52" rx="6"/>
<text x="100" y="87" font-size="36" text-anchor="middle" font-weight="bold" fill="#eee9fc">A</text>
<text x="141" y="90" font-size="50" font-weight="bold" font-style="italic" letter-spacing="-2">JungHyeon</text>
<text x="826" y="84" font-size="28" font-weight="bold" text-anchor="end">Software Engineer</text>

<path d="M74 112H826" stroke="#221f31" stroke-width="2"/>
<path d="M51 132H849V158H51Z" fill="#b6a0f7"/>
<path d="M51 162H849V188H51Z" fill="#8162dd"/>
<path d="M51 192H849V218H51Z" fill="#593aba"/>
<path d="M51 222H849V248H51Z" fill="#351e82"/>
<rect x="169" y="124" width="562" height="132" rx="66" fill="#242231" stroke="#eee9fc" stroke-width="6"/>
<rect x="328" y="161" width="244" height="58" rx="8" fill="#0b0b13" stroke="#777183" stroke-width="2"/>
<path d="M330 163H400Q410 190 400 217H330Z M570 163H516Q506 190 516 217H570Z" fill="#81758c"/>
${repeat(17, (i) => `<path d="M${346 + i * 13} 168v${i % 4 ? 9 : 18}" stroke="#eee9fc" stroke-width="2"/>`)}
${[243, 657]
  .map(
    (x) => `<g transform="translate(${x} 190)"><g class="hub">
<circle r="49" fill="#10101a" stroke="#635d72" stroke-width="2"/>
<circle r="37" fill="#e5deef"/><circle r="28" fill="#11111b"/>
${repeat(6, (i) => `<path d="M-5 -31H5V-19H-5Z" fill="#e5deef" transform="rotate(${i * 60})"/>`)}
</g></g>`
  )
  .join('')}
${thumbnail}
${line(title, 307, 36, true)}
${line(artist, 345, 27, false)}
<text x="824" y="303" font-size="19" font-family="Menlo,monospace" text-anchor="end" letter-spacing="1.4">${status}</text>
<text x="825" y="345" font-size="24" font-family="Menlo,monospace" text-anchor="end">${duration}</text>
</g><g transform="translate(0 48)">
<path d="M142 418L179 352H721L758 418" fill="#302d3e" stroke="#57526b" stroke-width="2"/>
<g fill="#d7c9ff">
<text x="450" y="394" font-size="23" text-anchor="middle" font-weight="bold" font-style="italic">fabric0de.fm</text>
<text x="72" y="391" font-size="19" font-family="Menlo,monospace">NR</text>
<text x="828" y="391" font-size="19" font-family="Menlo,monospace" text-anchor="end">C60</text></g>
<circle cx="237" cy="388" r="11" fill="#100e18"/><circle cx="663" cy="388" r="11" fill="#100e18"/></g></svg>\n`;
}
