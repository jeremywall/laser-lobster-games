import type { LastResult } from '@lobster/protocol';
import { findGame } from './games.ts';

/** What the lobby says about the game that just ended. */
export function resultText({ gameId, winnerNames, team, stars }: LastResult): string {
  const manifest = findGame(gameId)?.manifest;
  const name = manifest?.name ?? 'the game';
  if (winnerNames.length === 0) return `Nobody won ${name} this time.`;
  const everyone = winnerNames.length === 1 ? winnerNames[0]! : `${winnerNames.slice(0, -1).join(', ')} and ${winnerNames.at(-1)}`;
  if (stars) return `${everyone} got ${stars.got} out of ${stars.outOf} stars in ${name}!`;
  if (winnerNames.length === 1) return `${everyone} won ${name}!`;
  if (team ?? manifest?.coop) return `${everyone} won ${name} together!`;
  return `${winnerNames.join(' and ')} tied at ${name}!`;
}
