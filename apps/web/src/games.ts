import { offeredGames, optionProblem, pickOptions } from '@lobster/game-sdk';
import type { ClientGame, GameManifest } from '@lobster/game-sdk';
import { manifest as bubbleZap } from '@lobster/bubble-zap/manifest';
import { manifest as laserDodge } from '@lobster/laser-dodge/manifest';
import { manifest as bonkCity } from '@lobster/bonk-city/manifest';
import { manifest as bonkHideSeek } from '@lobster/bonk-hide-seek/manifest';
import { manifest as kittyDungeon } from '@lobster/kitty-dungeon/manifest';
import { manifest as turdToss } from '@lobster/turd-toss/manifest';
import { manifest as roadRascals } from '@lobster/road-rascals/manifest';
import { manifest as bonkRoyale } from '@lobster/bonk-royale/manifest';
import { manifest as bonkRoyaleX } from '@lobster/bonk-royale-x/manifest';
import { manifest as paintParty } from '@lobster/paint-party/manifest';
import { manifest as icebergSumo } from '@lobster/iceberg-sumo/manifest';
import { manifest as inputTest } from '@lobster/input-test/manifest';
import { manifest as inputTest3d } from '@lobster/input-test-3d/manifest';
import { manifest as basketball } from '@lobster/basketball/manifest';
import { manifest as bonkGolf } from '@lobster/bonk-golf/manifest';
import { manifest as dinerRush } from '@lobster/diner-rush/manifest';
import { manifest as bonkBilliards } from '@lobster/bonk-billiards/manifest';
import { manifest as dodgeball } from '@lobster/dodgeball/manifest';
import { manifest as statueSneak } from '@lobster/statue-sneak/manifest';
import { manifest as shadowTag } from '@lobster/shadow-tag/manifest';
import { manifest as yesterdaysGhost } from '@lobster/yesterdays-ghost/manifest';
import { manifest as booPatrol } from '@lobster/boo-patrol/manifest';
import { manifest as grandmasPurse } from '@lobster/grandmas-purse/manifest';
import { manifest as reverseZoo } from '@lobster/reverse-zoo/manifest';
import { manifest as tinyKaiju } from '@lobster/tiny-kaiju/manifest';
import { manifest as lawnTimeAgo } from '@lobster/lawn-time-ago/manifest';
import { manifest as hauntedBurrito } from '@lobster/haunted-burrito/manifest';
import { manifest as snackBombers } from '@lobster/snack-bombers/manifest';
import { manifest as paperPilots } from '@lobster/paper-pilots/manifest';
import { manifest as kittyCatwalk } from '@lobster/kitty-catwalk/manifest';
import { manifest as bonkRoyaleZ } from '@lobster/bonk-royale-z/manifest';
import { manifest as neonWreckers } from '@lobster/neon-wreckers/manifest';
import { manifest as dogfightClub } from '@lobster/dogfight-club/manifest';
import { manifest as neonAces } from '@lobster/neon-aces/manifest';

export interface GameEntry {
  manifest: GameManifest;
  /** Downloaded only when someone plays it, so the site stays quick. */
  load(): Promise<{ game: ClientGame }>;
}

/** Add new games here and in apps/server/src/games.ts. */
export const games: GameEntry[] = [
  { manifest: neonAces, load: () => import('@lobster/neon-aces/client') },
  { manifest: dogfightClub, load: () => import('@lobster/dogfight-club/client') },
  { manifest: neonWreckers, load: () => import('@lobster/neon-wreckers/client') },
  { manifest: bonkRoyaleZ, load: () => import('@lobster/bonk-royale-z/client') },
  { manifest: kittyCatwalk, load: () => import('@lobster/kitty-catwalk/client') },
  { manifest: paperPilots, load: () => import('@lobster/paper-pilots/client') },
  { manifest: snackBombers, load: () => import('@lobster/snack-bombers/client') },
  { manifest: hauntedBurrito, load: () => import('@lobster/haunted-burrito/client') },
  { manifest: lawnTimeAgo, load: () => import('@lobster/lawn-time-ago/client') },
  { manifest: tinyKaiju, load: () => import('@lobster/tiny-kaiju/client') },
  { manifest: reverseZoo, load: () => import('@lobster/reverse-zoo/client') },
  { manifest: grandmasPurse, load: () => import('@lobster/grandmas-purse/client') },
  { manifest: booPatrol, load: () => import('@lobster/boo-patrol/client') },
  { manifest: yesterdaysGhost, load: () => import('@lobster/yesterdays-ghost/client') },
  { manifest: shadowTag, load: () => import('@lobster/shadow-tag/client') },
  { manifest: statueSneak, load: () => import('@lobster/statue-sneak/client') },
  { manifest: dodgeball, load: () => import('@lobster/dodgeball/client') },
  { manifest: bonkBilliards, load: () => import('@lobster/bonk-billiards/client') },
  { manifest: dinerRush, load: () => import('@lobster/diner-rush/client') },
  { manifest: bonkGolf, load: () => import('@lobster/bonk-golf/client') },
  { manifest: basketball, load: () => import('@lobster/basketball/client') },
  { manifest: inputTest3d, load: () => import('@lobster/input-test-3d/client') },
  { manifest: inputTest, load: () => import('@lobster/input-test/client') },
  { manifest: icebergSumo, load: () => import('@lobster/iceberg-sumo/client') },
  { manifest: paintParty, load: () => import('@lobster/paint-party/client') },
  { manifest: roadRascals, load: () => import('@lobster/road-rascals/client') },
  { manifest: turdToss, load: () => import('@lobster/turd-toss/client') },
  { manifest: bonkRoyaleX, load: () => import('@lobster/bonk-royale-x/client') },
  { manifest: bonkRoyale, load: () => import('@lobster/bonk-royale/client') },
  { manifest: bonkCity, load: () => import('@lobster/bonk-city/client') },
  { manifest: bonkHideSeek, load: () => import('@lobster/bonk-hide-seek/client') },
  { manifest: kittyDungeon, load: () => import('@lobster/kitty-dungeon/client') },
  { manifest: laserDodge, load: () => import('@lobster/laser-dodge/client') },
  { manifest: bubbleZap, load: () => import('@lobster/bubble-zap/client') },
];

/** The games this lobby can play: test-only ones only show up when the server has test tools on (the beta site). */
export const offered = (testTools: boolean) => offeredGames(games, testTools);

export const findGame = (id: string) => games.find((g) => g.manifest.id === id);

const DAY = 86_400_000;
/** Games added this many days ago or less get a New badge. */
const NEW_FOR_DAYS = 21;
/** A tag gets its own shelf once this many games have it. The rest are under All games. */
const MIN_SHELF = 2;
const PLAYED_KEY = 'laser-lobster-played';

const addedTime = (g: GameManifest) => (g.added ? Date.parse(g.added) : 0);

export const isNew = (g: GameManifest, now = Date.now()) =>
  g.added !== undefined && now - addedTime(g) <= NEW_FOR_DAYS * DAY;

/** Newest first; games without a date go last, in registry order. */
export const newestFirst = (testTools: boolean) => offered(testTools).sort((a, b) => addedTime(b.manifest) - addedTime(a.manifest));

/** The card's two colors, made up from the id when the game has none. */
export function gameColors(g: GameManifest): [string, string] {
  if (g.colors) return g.colors;
  let hue = 0;
  for (const ch of g.id) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return [`hsl(${hue} 80% 58%)`, `hsl(${(hue + 50) % 360} 70% 24%)`];
}

export const playerRange = (g: GameManifest) =>
  g.minPlayers === g.maxPlayers ? `${g.maxPlayers} players` : `${g.minPlayers}–${g.maxPlayers} players`;

/**
 * Why the host can't start this game right now, or null if they can. `picks` are the host's
 * choices of the game's options; any left out are on their defaults for this many people.
 */
export function cantStart(g: GameManifest, online: number, bots: number, picks: Record<string, string> = {}): string | null {
  const helpers = g.bots ? bots : 0;
  if (online + helpers < g.minPlayers) return `Needs ${g.minPlayers} players`;
  if (online > g.maxPlayers) return `Only ${g.maxPlayers} can play`;
  const options = g.options ?? [];
  return optionProblem(options, pickOptions(options, picks, online), online, helpers);
}

export interface Shelf {
  title: string;
  entries: GameEntry[];
}

/** The rows of the game browser: what you played, what's new, then one per tag, biggest first. */
export function shelves(played: string[], testTools: boolean): Shelf[] {
  const result: Shelf[] = [];
  const lately = played.map(findGame).filter((g): g is GameEntry => g !== undefined && (testTools || !g.manifest.testOnly));
  if (lately.length > 0) result.push({ title: 'Played lately', entries: lately });
  const fresh = newestFirst(testTools).filter((g) => isNew(g.manifest));
  if (fresh.length > 0) result.push({ title: 'New', entries: fresh });
  const byTag = new Map<string, GameEntry[]>();
  for (const g of offered(testTools)) {
    for (const tag of g.manifest.tags ?? []) byTag.set(tag, [...(byTag.get(tag) ?? []), g]);
  }
  const tagShelves = [...byTag].sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b));
  for (const [title, entries] of tagShelves) if (entries.length >= MIN_SHELF) result.push({ title, entries });
  return result;
}

export function searchGames(query: string, testTools: boolean): GameEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return offered(testTools).filter(({ manifest: g }) => {
    const text = [g.name, g.tagline, g.about ?? '', ...(g.tags ?? [])].join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** Every game players can see (not test-only), newest first, for the About page. */
export const gamesSoFar = () => newestFirst(false);

export const allByName = (testTools: boolean) => offered(testTools).sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));

/** Game ids this browser played, most recent first. */
export function loadPlayed(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(PLAYED_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string' && findGame(id)) : [];
  } catch {
    return [];
  }
}

export function rememberPlayed(id: string) {
  const played = [id, ...loadPlayed().filter((p) => p !== id)].slice(0, 10);
  try {
    localStorage.setItem(PLAYED_KEY, JSON.stringify(played));
  } catch { /* Storage is blocked; the shelf just stays empty. */ }
}
