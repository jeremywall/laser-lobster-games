/** A picture of each fold for the picker, from above. Its colors come from the page: `--player` is yours. */

const paper = 'fill="#fffdf4" stroke="#1d2c63" stroke-width="2.5" stroke-linejoin="round"';
const main = 'fill="var(--player)" stroke="#1d2c63" stroke-width="2.5" stroke-linejoin="round"';
const crease = 'fill="none" stroke="#1d2c63" stroke-width="2" stroke-linecap="round"';
const svg = (inside: string) => `<svg viewBox="0 0 100 100" aria-hidden="true">${inside}</svg>`;

export const PICTURES: readonly string[] = [
  svg(`<path ${main} d="M50 4 L78 92 L22 92Z"/><path ${paper} d="M50 4 L68 92 L32 92Z"/><path ${crease} d="M50 12 V92"/>`),
  svg(`<path ${main} d="M40 20 H60 L96 44 V62 L60 66 H40 L4 62 V44Z"/><path ${paper} d="M40 20 H60 L80 33 V64 L60 66 H40 L20 64 V33Z"/><path ${paper} d="M44 66 H56 L66 86 V94 H34 V86Z"/><path ${crease} d="M50 22 V94"/>`),
  svg(`<path ${main} d="M50 8 L94 72 L88 90 L74 78 L26 78 L12 90 L6 72Z"/><path ${paper} d="M50 8 L78 80 L50 88 L22 80Z"/><path ${crease} d="M50 16 V86"/>`),
  svg(`<path ${paper} d="M30 14 L56 8 L80 20 L93 44 L86 72 L64 92 L36 90 L12 72 L8 42Z"/><path ${main} d="M56 8 L80 20 L62 38Z M12 72 L34 60 L36 90Z M86 72 L66 62 L93 44Z"/><path ${crease} d="M30 14 L62 38 L34 60 L8 42 M62 38 L66 62 L34 60 M66 62 L64 92"/>`),
];
