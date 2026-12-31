import type { LastResult } from '@lobster/protocol';
import { findGame } from './games.ts';

const list = (names: string[]) => (names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** What the lobby says about the game that just ended. */
export function resultText({ gameId, winnerNames, team, stars }: LastResult): string {
  const manifest = findGame(gameId)?.manifest;
  const name = manifest?.name ?? 'the game';
  if (stars?.names.length) return `${list(stars.names)} got ${stars.got} out of ${stars.outOf} stars in ${name}!`;
  if (winnerNames.length === 0) return `Nobody won ${name} this time.`;
  if (winnerNames.length === 1) return `${winnerNames[0]} won ${name}!`;
  if (team ?? manifest?.coop) return `${list(winnerNames)} won ${name} together!`;
  return `${winnerNames.join(' and ')} tied at ${name}!`;
}
