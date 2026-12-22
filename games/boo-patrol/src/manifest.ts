import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'boo-patrol',
  name: 'Boo Patrol',
  version: pkg.version,
  tagline: 'Team up to beam, drag and lunchbox every ghost before the hotel gets too scary!',
  emoji: '👻',
  about:
    'Everyone against the ghosts! You’re a crew of kids with homemade ghost-catching gear, called to a haunted hotel. Follow your beeping scanner to the ghosts hiding in the furniture, shine your beam to flush them out, and hold on tight: one beam slows a ghost, and two can drag it. Slide a lunchbox trap underneath, which pops open by itself, and carry the ghost back to the van. Don’t let your beam overheat, don’t cross anyone else’s, dodge the slime, and mind the vases: whatever breaks comes out of your pay. Bank every ghost before the fright meter fills up, vote for an upgrade, and head up to the second floor, where the ghosts have new tricks: one pelts you with pies and plates, one pretends to be a lamp, a chair or a plant, one jumps into a teammate and flips their controls until you blow it out with the hair dryer, and a big one bursts into three. Then it’s up to the attic and out onto the roof, where all the racket wakes Old Grumblewick, the giant ghost who never checked out. Wear him out together while you dodge slime and falling furniture, catch him in both traps at once, and see who gets which silly award. Bots fill in for missing crewmates, and the crew wins or loses together.',
  tags: ['Adventure', 'Spooky'],
  colors: ['#7b5cd6', '#1d1440'],
  added: '2026-12-22',
  minPlayers: 1,
  maxPlayers: 4,
  bots: true,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  // Everyone wins or loses together.
  coop: true,
  options: [
    {
      key: 'difficulty', label: 'Difficulty', choices: [
        { value: 'normal', label: 'Normal' },
        { value: 'easy', label: 'Easy' },
        { value: 'hard', label: 'Hard' },
      ],
    },
  ],
  controls: [
    { action: 'Move (relative to the camera)', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push), or d-pad (full speed, eight directions)', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Look around (your beam points where you look)', pad: 'Right stick (up looks up)', touch: 'Mouse: click the game to lock the pointer, then move it (Esc lets go; if the browser won’t lock, drag). Touch: drag anywhere outside the joystick, or on the Beam button' },
    { action: 'Beam (hold)', keys: 'F (hold)', pad: 'R2 (RT) (hold)', touch: 'Mouse: left button (hold). Touch: Beam button (hold)' },
    { action: 'Use: pick up a trap, slide it (it opens by itself), bank a ghost, or blow slime off (or a ghost out of) a teammate', keys: 'E', pad: '□ (X)', touch: 'Use button (it says what it will do)' },
    { action: 'Vote for an upgrade, between floors', keys: '1, 2 or 3, or left and right and then E, Enter or Space', pad: 'Left stick or d-pad to look, □ (X) or ✕ (A) to vote', touch: 'Tap or click one' },
  ],
};
