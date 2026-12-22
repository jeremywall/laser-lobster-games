import { doorsFor, treasureSpots, walkFrom } from './house.ts';
import type { Spot } from './house.ts';
import { crownSpots, isTaken } from './things.ts';
import { BIG_PIECES, BIG_WORTH, PIECE_FROM_DOOR, PIECE_GAP, SMALL_PIECES, SMALL_WORTH, VAULT_PIECES, VAULT_WORTH } from './tuning.ts';

/** Choosing where each round's treasure starts. */

export interface Placed extends Spot { worth: number }

const spots = treasureSpots(PIECE_FROM_DOOR).filter((s) => !isTaken(s));
/** How many random layouts to pick the fairest from. */
const TRIES = 300;
/** The big pieces are among this much of the round's pieces that are furthest from the doors. */
const BIG_AMONG = 0.6;
/** The last round leaves out this much of the house nearest the doors. */
const HARDEST = 0.4;

/**
 * What each door could expect to get from these pieces, if pieces mostly go to whoever is nearest. Each piece is
 * shared out between the doors, and the share falls off with the walk.
 */
export function sharesOf(pieces: readonly Placed[], doors: readonly number[]): number[] {
  const shares = doors.map(() => 0);
  for (const piece of pieces) {
    const pull = doors.map((d) => (walkFrom(d, piece) + 3) ** -2);
    const all = pull.reduce((a, b) => a + b, 0);
    pull.forEach((p, i) => { shares[i]! += (piece.worth * p) / all; });
  }
  return shares;
}

/** 0 is perfectly fair, and 1 is one door getting everything it can and another nothing. */
export function unfairness(pieces: readonly Placed[], doors: readonly number[]): number {
  const shares = sharesOf(pieces, doors);
  return 1 - Math.min(...shares) / Math.max(...shares);
}

/** How far a spot is from the nearest door in use. */
export const walkToNearest = (at: Spot, doors: readonly number[]) => Math.min(...doors.map((d) => walkFrom(d, at)));

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const left = [...list];
  return list.map(() => left.splice(Math.floor(random() * left.length), 1)[0]!);
}

/** The crowns in the vault, the same every round. */
export const crownsFor = (players: number): Placed[] =>
  crownSpots(Math.ceil(VAULT_PIECES.base + VAULT_PIECES.each * players)).map((s) => ({ ...s, worth: VAULT_WORTH }));

/**
 * This round's treasure outside the vault. The first round uses the half of the house nearest the doors, and the last round
 * leaves out the nearest part (HARDEST). The big pieces are among the furthest of each round's.
 */
export function placeTreasure(players: number, round: number, rounds: number, random: () => number): Placed[] {
  const doors = doorsFor(players);
  const big = BIG_PIECES.base + BIG_PIECES.each * players;
  const count = big + SMALL_PIECES.base + SMALL_PIECES.each * players;
  const far = new Map(spots.map((s) => [s, walkToNearest(s, doors)]));
  const byWalk = [...spots].sort((a, b) => far.get(a)! - far.get(b)!);
  const from = Math.floor(byWalk.length * HARDEST * (rounds > 1 ? (round - 1) / (rounds - 1) : 0));
  const band = byWalk.slice(from, from + Math.ceil(byWalk.length / 2));

  let best: Placed[] = [];
  let bestScore = Infinity;
  for (let i = 0; i < TRIES; i++) {
    const picked: Spot[] = [];
    // Spread out, closing up only if there isn't room.
    for (let gap = PIECE_GAP; picked.length < count && gap > 0.5; gap -= 0.4) {
      for (const s of shuffled(band, random)) {
        if (picked.length < count && picked.every((p) => Math.hypot(p.x - s.x, p.z - s.z) >= gap)) picked.push(s);
      }
    }
    picked.sort((a, b) => far.get(b)! - far.get(a)!);
    const bigs = new Set(shuffled(picked.slice(0, Math.max(big, Math.ceil(count * BIG_AMONG))), random).slice(0, big));
    const pieces = picked.map((s) => ({ ...s, worth: bigs.has(s) ? BIG_WORTH : SMALL_WORTH }));
    const score = unfairness(pieces, doors);
    if (score < bestScore) {
      best = pieces;
      bestScore = score;
    }
  }
  return best;
}
