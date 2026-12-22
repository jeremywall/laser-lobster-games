import type { NewsPicture } from './pictures.ts';
import type { State } from './shared.ts';
import { KEYS_BONUS } from './tuning.ts';

/** Trouble, announced in a few words over the back of the room, so nobody misses what's going on. */
export interface News {
  text: string;
  picture: NewsPicture;
  /** It's about you, or something you need to do at once. */
  isYours: boolean;
}

/** The biggest thing that's just happened, if anything has. */
export function newsFor(before: State, after: State, me: string, nameOf: (id: string) => string): News | null {
  if (after.phase !== 'play') return null;
  const news = (picture: NewsPicture, text: string, isYours = false): News => ({ picture, text, isYours });
  const more = (key: 'timeouts' | 'escapes') =>
    after.players.find((p) => p[key] > (before.players.find((q) => q.id === p.id)?.[key] ?? 0))?.id;

  const escaped = more('escapes');
  if (escaped === me) return news('keys', `You opened the door! +${KEYS_BONUS} peanuts!`, true);
  if (escaped) return news('keys', `${nameOf(escaped)} opened the door! +${KEYS_BONUS} peanuts!`);
  if (before.keys && !after.keys) return news('gorilla', 'The gorilla took his keys back!');
  const caught = more('timeouts');
  if (caught === me) return news('gorilla', 'He saw that shove! Time-out for you!', true);
  if (after.keys && !before.keys) return news('keys', `The gorilla dropped his keys! Take them to the door for +${KEYS_BONUS}!`, true);
  const holder = after.keys?.by ?? null;
  if (holder !== null && holder !== before.keys?.by) {
    return holder === me ? news('keys', 'You have the keys! Get to the door!', true) : news('keys', `${nameOf(holder)} has the keys! Shove them!`);
  }
  if (caught) return news('gorilla', `He saw ${nameOf(caught)} shove! Time-out!`);
  if (after.gorilla?.does === 'knock' && !before.gorilla) {
    return after.keys
      ? news('gorilla', 'The gorilla’s coming back for his keys!')
      : news('gorilla', 'Here comes the gorilla! Don’t let him see you shove!');
  }
  if (after.swaps > before.swaps) return news('monkey', 'A monkey swapped the sign!', true);
  return null;
}
