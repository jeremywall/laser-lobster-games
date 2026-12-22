import type { PlaceId } from './room.ts';
import type { Part, Pose, PropKind } from './signs.ts';

/**
 * The pictures on the signs and buttons, drawn here so they look the same on every device. Each is the inside
 * of a 48 x 48 SVG.
 */

const INK = '#3b2414';
const line = (d: string, width = 5, color = '#24507f') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}" fill-rule="evenodd" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
/** A round head with messy hair. */
const head = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="6" fill="#f2b98a" stroke="${INK}" stroke-width="1.8"/>`
  + `<path d="M${x - 6} ${y - 1}l-2-5 4 1 0-5 4 3 3-4 2 5 4-1-2 6q-6-5-13 0z" fill="#7a4a22"/>`;
const floor = line('M5 45H43', 2, '#b08a5a');

const POSE_ART: Record<Pose, string> = {
  sit: floor + line('M18 20V35H33V43') + line('M18 24L29 29') + line('M10 43V29', 2.5, '#b08a5a') + line('M10 36H22', 2.5, '#b08a5a') + head(18, 12),
  jump: floor + line('M24 18V28L16 32 18 38M24 28L32 32 30 38') + line('M24 20L13 11M24 20L35 11') + line('M12 41V38M36 41V38M24 42V40', 2, INK) + head(24, 11),
  dance: floor + line('M25 18L22 29 13 42M22 29L33 32 30 42') + line('M25 20L37 12M25 20L14 25 9 17') + line('M40 27V19L44 18V25', 2, INK)
    + `<circle cx="38.6" cy="27" r="2" fill="${INK}"/><circle cx="42.6" cy="25" r="2" fill="${INK}"/>` + head(26, 11),
  wave: floor + line('M21 18V31L15 43M21 31L27 43') + line('M21 21L12 29M21 21L33 18 36 8') + line('M41 5Q44 9 42 14M30 6Q28 9 29 13', 2, INK) + head(20, 11),
  lie: floor + line('M16 37H43') + line('M20 37L27 41') + `<path d="M22 27h6l-6 7h6M32 15h8l-8 9h8" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`
    + head(10, 35),
};

const PROP_ART: Record<PropKind, string> = {
  lamp: line('M24 24V40', 4, '#8a5a2b') + shape('M15 5H33L41 24H7Z', '#ffd84a') + shape('M13 43Q13 38 24 38T35 43Z', '#c98440'),
  phone: shape('M10 43L15 23H33L38 43Z', '#e2463c') + '<circle cx="24" cy="33" r="6.5" fill="#fff" stroke="#3b2414" stroke-width="2"/><circle cx="24" cy="33" r="2" fill="#3b2414"/>'
    + shape('M4 20Q4 8 24 8T44 20L43 24H33L32 17H16L15 24H5Z', '#c9332b'),
  shoe: shape('M5 14L17 13 26 24 38 27Q45 29 44 36H5Z', '#f0563a') + shape('M4 35H45V41H4Z', '#fff') + line('M18 20L23 16M22 25L27 21', 2.5, '#fff'),
  pillow: shape('M6 12Q24 17 42 12 38 24 42 37 24 32 6 37 10 24 6 12Z', '#9ad0f5') + line('M17 17V32M24 18V31M31 17V32', 2, '#fff'),
  toaster: shape('M11 18V8Q17 3 23 8V18ZM25 18V8Q31 3 37 8V18Z', '#d9964a') + shape('M5 42V22Q5 16 11 16H37Q43 16 43 22V42Z', '#b9c4cf')
    + line('M12 25H30M12 31H30', 2, '#7f8c99') + shape('M35 24H39V32H35Z', '#e2463c'),
  umbrella: line('M24 8V40Q24 45 29 45T34 40', 3.5, '#8a5a2b') + shape('M4 25Q6 5 24 5T44 25Q39 20 34 25 29 20 24 25 19 20 14 25 9 20 4 25Z', '#a05ad6'),
  banana: shape('M12 5L17 5Q17 28 42 31 45 34 42 38 28 45 16 34 7 24 12 5Z', '#ffdb3d') + shape('M11 4H18V9H12Z', '#8a5a2b') + line('M16 18Q21 32 38 35', 1.6, '#c79a14'),
  duck: shape('M5 26Q9 30 19 25 25 22 23 16 23 6 32 6T41 16Q40 21 36 24 43 28 40 35 36 43 23 43 6 43 5 26Z', '#ffdb3d')
    + shape('M39 13L47 16 39 19Z', '#ff9226') + '<circle cx="34" cy="13" r="2" fill="#3b2414"/>' + line('M16 33Q24 38 30 31', 2, '#c79a14'),
  briefcase: line('M17 14V8H31V14', 4, '#4a2a12') + shape('M4 14H44V41H4Z', '#a86430') + line('M5 25H43', 2.4, '#6b3a18') + shape('M12 21H18V29H12ZM30 21H36V29H30Z', '#ffd23d'),
  stapler: shape('M4 37H45V43H4Z', '#59616e') + shape('M6 36L4 27 40 8Q46 8 46 14L45 18 12 35Z', '#e2463c') + line('M13 34L44 21', 3, '#c7d0d9') + '<circle cx="10" cy="31" r="2.4" fill="#fff"/>',
  mug: line('M35 21Q45 20 44 28T34 35', 4.5, '#3f8fe0') + shape('M7 15H36V38Q36 43 31 43H12Q7 43 7 38Z', '#fffdf5') + shape('M7 23H36V32H7Z', '#3f8fe0') + line('M16 10Q13 7 16 3M26 10Q23 7 26 3', 2.4, INK),
  keyboard: shape('M3 14H45V37H3Z', '#d9d2bd') + line('M9 20H11M16 20H18M23 20H25M30 20H32M37 20H39M9 26H11M16 26H18M30 26H32M37 26H39', 4, '#5b6b86')
    + line('M23 26H25', 4, '#ff7f50') + line('M15 32H33', 4, '#5b6b86'),
  tie: shape('M18 3H30L28 12H20Z', '#2f62c9') + shape('M20 12H28L34 36 24 46 14 36Z', '#3f74e0') + line('M19.5 21L28.5 17M17.5 29L31 23M16 37L33 30', 2.6, '#ffd84a'),
  donut: shape('M24 5A19 19 0 0 1 24 43 19 19 0 0 1 24 5ZM24 18A6 6 0 0 0 24 30 6 6 0 0 0 24 18Z', '#ff7fb0') + line('M12 18L15 20M20 10L23 11M33 13L31 16M38 23L36 26M33 34L30 33M22 38L24 36M12 30L15 29', 2.6, '#fff')
    + line('M27 9L29 11M9 24L11 25M37 31L35 33', 2.6, '#ffe14d'),
  clipboard: shape('M8 7H40V45H8Z', '#9a6232') + shape('M12 12H36V41H12Z', '#fffdf5') + shape('M17 3H31V12H17Z', '#aab6c2') + line('M16 19H32M16 26H29M16 33H32', 2.6, '#4a5a78'),
  plunger: line('M24 4V26', 5, '#c98f4e') + shape('M9 38Q10 24 24 24T39 38Z', '#d8432f') + shape('M6 37H42V43H6Z', '#b5341f'),
};

const PLACE_ART: Record<PlaceId, string> = {
  couch: shape('M9 27V12Q9 8 14 8H34Q39 8 39 12V27Z', '#4fa88f') + shape('M9 26H39V37H9Z', '#66c4a9') + shape('M3 21Q3 17 7 17T11 21V39H3ZM37 21Q37 17 41 17T45 21V39H37Z', '#3d8b75')
    + line('M24 27V36', 2, '#3d8b75') + line('M7 40V43M41 40V43', 3, INK),
  tv: line('M24 12L15 3M24 12L33 3', 2.5, INK) + shape('M4 12H44V38H4Z', '#8a5a2b') + shape('M8 16H34V34H8Z', '#8fe0ff')
    + '<circle cx="39" cy="20" r="2.2" fill="#ffd84a"/><circle cx="39" cy="28" r="2.2" fill="#ffd84a"/>' + line('M12 38V44M36 38V44', 3, INK),
  rug: shape('M11 14H37L45 38H3Z', '#d8574a') + shape('M15 19H33L38 33H10Z', '#ffd98a') + shape('M20 23H28L30 29H18Z', '#d8574a') + line('M3 38V42M12 38V42M20 38V42M28 38V42M36 38V42M45 38V42', 2, '#ffd98a'),
  mailbox: shape('M20 28H28V45H20Z', '#8a5a2b') + shape('M6 28V17Q6 8 15 8H33Q42 8 42 17V28Z', '#3f7fd1') + shape('M6 28V17Q6 8 14 8T22 17V28Z', '#7db1ee')
    + line('M34 18V5H39', 3, '#e2463c') + line('M11 18H17', 2, INK),
  copier: shape('M8 5H40V13H8Z', '#8d99a6') + shape('M4 13H44V43H4Z', '#d9dfe6') + shape('M8 17H26V22H8Z', '#8ff09a') + shape('M14 27H40V31H14Z', '#59616e') + shape('M18 29H36V40H18Z', '#fffdf5')
    + '<circle cx="27" cy="36" r="2.6" fill="#8a5a2b"/><circle cx="23.5" cy="33" r="1.2" fill="#8a5a2b"/><circle cx="27" cy="31.8" r="1.2" fill="#8a5a2b"/><circle cx="30.5" cy="33" r="1.2" fill="#8a5a2b"/><circle cx="35" cy="20" r="2.2" fill="#e2463c"/>',
  cooler: shape('M15 24V8Q15 3 20 3H28Q33 3 33 8V24Z', '#8fdcff') + shape('M12 24H36V45H12Z', '#eef3f7') + shape('M17 29H31V36H17Z', '#b9c4cf') + line('M21 31V33', 3, '#3f7fd1') + line('M27 31V33', 3, '#e2463c')
    + '<circle cx="21" cy="17" r="2" fill="#fff"/><circle cx="27" cy="11" r="2" fill="#fff"/>',
  swivel: shape('M13 4H35L33 23H15Z', '#6a4fc0') + shape('M9 23H39V31H9Z', '#8a6fe0') + line('M24 31V39M10 42L24 38 38 42', 3.5, '#3a424d') + '<circle cx="10" cy="43" r="2.6" fill="#3b2414"/><circle cx="24" cy="43" r="2.6" fill="#3b2414"/><circle cx="38" cy="43" r="2.6" fill="#3b2414"/>',
  plant: shape('M24 30Q6 28 5 12 21 12 24 30ZM24 30Q42 28 43 12 27 12 24 30Z', '#4c9a45') + shape('M24 31Q14 16 24 2 34 16 24 31Z', '#65b85a') + shape('M11 29H37L34 45H14Z', '#e07a4a')
    + '<circle cx="20" cy="36" r="2" fill="#3b2414"/><circle cx="28" cy="36" r="2" fill="#3b2414"/>' + line('M20 40Q24 43 28 40', 1.8, INK),
};

/** Two people side by side, with a heart between them. */
const PARTNER_ART = floor + line('M12 24V34L8 43M12 34L16 43M36 24V34L32 43M36 34L40 43') + line('M12 26L24 31 36 26', 4.5) + head(12, 17) + head(36, 17)
  + shape('M24 15Q17 9 19 5 22 2 24 6 26 2 29 5 31 9 24 15Z', '#ff5a78');

/** The troublemakers, for the news and the board at feeding time. */
const NEWS_ART = {
  gorilla: shape('M5 44Q5 31 14 29H34Q43 31 43 44Z', '#c9a35e') + shape('M8 24Q6 9 24 9T40 24Q42 38 24 38T8 24Z', '#59616e')
    + '<circle cx="17" cy="20" r="5" fill="#fff"/><circle cx="31" cy="20" r="5" fill="#fff"/><circle cx="18" cy="21" r="2.3" fill="#14202b"/><circle cx="30" cy="21" r="2.3" fill="#14202b"/>'
    + shape('M13 30Q14 25 24 25T35 30Q34 36 24 36T13 30Z', '#a9b0ba') + line('M18 32Q24 29 30 32', 2, INK) + shape('M9 13Q9 3 24 3T39 13L44 15H4Z', '#8a6a35'),
  monkey: '<circle cx="8" cy="24" r="7" fill="#d9a878" stroke="#3b2414" stroke-width="2.2"/><circle cx="40" cy="24" r="7" fill="#d9a878" stroke="#3b2414" stroke-width="2.2"/>'
    + shape('M8 22Q8 6 24 6T40 22Q41 42 24 42T8 22Z', '#8a5530') + shape('M13 20Q14 13 24 17 34 13 35 20 36 26 33 28 34 38 24 38T15 28Q12 26 13 20Z', '#f0c79a')
    + '<circle cx="19" cy="22" r="2.6" fill="#14202b"/><circle cx="29" cy="22" r="2.6" fill="#14202b"/>' + line('M18 31Q24 37 31 30', 2.4, INK),
  keys: `<g transform="rotate(38 24 24)">${shape('M24 1A11 11 0 0 1 28 22V29H36V35H28V38H34V44H28V47H20V22A11 11 0 0 1 24 1ZM24 7A5 5 0 0 0 24 17 5 5 0 0 0 24 7Z', '#ffd23d')}</g>`,
  trough: shape('M6 25Q12 13 19 19 23 9 30 17 38 12 42 25Z', '#93a83a') + '<circle cx="18" cy="21" r="2.2" fill="#d5e07a"/><circle cx="31" cy="20" r="2.6" fill="#d5e07a"/>'
    + line('M13 10Q10 7 13 3M24 8Q21 5 24 1M35 9Q32 6 35 2', 2, '#93a83a') + shape('M3 24H45L40 42H8Z', '#b0763c') + line('M11 32H37', 2, '#7a4a22'),
  // A loudspeaker, for the zoo's own announcements.
  speaker: shape('M4 18H13L31 7V41L13 30H4Z', '#ffcf5c') + shape('M8 30H15L18 42H11Z', '#b0763c') + line('M36 17Q40 24 36 31M41 11Q48 24 41 37', 3, INK),
} as const;
export type NewsPicture = keyof typeof NEWS_ART;

const svg = (inside: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${inside}</svg>`;

export const posePicture = (pose: Pose) => svg(POSE_ART[pose]);
export const newsPicture = (id: NewsPicture) => svg(NEWS_ART[id]);
export const propPicture = (kind: PropKind) => svg(PROP_ART[kind]);
/** An open hand, for the Grab button with nothing to put down. */
export const HAND = svg(shape('M15 44Q10 34 6 27 5 23 9 23L14 29V10Q17 6 20 10V22 6Q23 2 26 6V22 8Q29 4 32 8V24 14Q35 10 38 14V32Q37 40 33 44Z', '#f2b98a'));
/** Two hands pushing. */
export const SHOVE = svg(line('M4 16H17M4 34H17', 7, '#24507f') + shape('M17 9Q26 7 28 16 27 24 17 23ZM17 27Q26 25 28 34 27 42 17 41Z', '#f2b98a') + line('M34 14L42 10M35 25H45M34 36L42 40', 3, INK));

/** One tile of a sign's picture. A prop to hold has a hand under it, one to be near has rings round it, and a place has a pin. */
export function partPicture(part: Part): string {
  const small = (inside: string) => `<g transform="translate(6 1) scale(.75)">${inside}</g>`;
  if (part.need === 'pose') return svg(POSE_ART[part.what]);
  if (part.need === 'partner') return svg(PARTNER_ART);
  if (part.need === 'hold') return svg(small(PROP_ART[part.what]) + line('M5 38Q24 49 43 38', 6, '#f2b98a') + line('M5 43Q24 53 43 43', 1.6, INK));
  if (part.need === 'near') {
    return svg('<ellipse cx="24" cy="36" rx="22" ry="9" fill="#ffe89a" stroke="#d99a1c" stroke-width="2.5" stroke-dasharray="5 3.4"/>' + small(PROP_ART[part.what]));
  }
  return svg(`<g transform="translate(2 11) scale(.76)">${PLACE_ART[part.what]}</g>` + shape('M37 23Q28 13 30 8 32 2 37 2T44 8Q46 13 37 23Z', '#ff5a48') + '<circle cx="37" cy="9.500" r="2.6" fill="#fff"/>');
}
