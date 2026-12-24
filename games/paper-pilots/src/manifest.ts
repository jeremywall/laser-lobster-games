import type { GameManifest } from '@lobster/game-sdk';
import { AREAS, AREA_LOOKS } from './names.ts';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'paper-pilots',
  name: 'Paper Pilots',
  version: pkg.version,
  tagline: 'You’re a paper plane loose in a giant office at night. Ride the breeze and race to the open window!',
  emoji: '✈️',
  about:
    'Everyone’s gone home, and the paper planes are racing: through the cubicles, the break room, the copy room, the boss’s office and the server room, in a different order every time, to an open window that’s never in the same place. You’ve got no engine: point your nose down to go faster and up to climb, but climb too long and you’ll stall. Orange ribbons are warm air that lifts you, from floor vents and hot copiers. Blue ones are fans that push you along. Pick a fold before each race: the speedy Dart, the floaty Glider, the twisty Stunt, or the Crumpled Ball, which flies terribly but bounces off everything. Hard bumps crumple you, so fly past a tape dispenser to get flat again, and keep out of the coffee: it makes you soggy until you fly over something hot. Fly through hanging cords to switch fans on or off, and look in the floating drawers for sticky notes, rubber bands and paper clips to throw. Land on the floor and a printer prints you again at your last checkpoint. Stay out of the shredder, and look for shortcuts through the air ducts. Watch out for the office cat, the robot vacuum, the sprinklers and the night cleaner’s leaf blower. There’s an easy setting that keeps you level. The most points over 3 or 5 races wins.',
  tags: ['Racing', 'Action'],
  colors: ['#ffb45c', '#1d2c63'],
  added: '2026-12-23',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  options: [
    { key: 'races', label: 'Races', choices: [{ value: '3', label: '3 races (about 7 minutes)' }, { value: '5', label: '5 races (about 11 minutes)' }] },
    // Read by botSkillOf in bot.ts. Normal is first because the first choice is the default.
    { key: 'botSkill', label: 'Bot skill', choices: [{ value: 'normal', label: 'Normal' }, { value: 'easy', label: 'Easy' }, { value: 'hard', label: 'Hard' }] },
  ],
  testOptions: [
    { key: 'first', label: 'First area', choices: [{ value: 'random', label: 'A random one' }, ...AREAS.map((value) => ({ value, label: AREA_LOOKS[value].name }))] },
    { key: 'last', label: 'Last area', choices: [{ value: 'random', label: 'A random one' }, ...AREAS.map((value) => ({ value, label: AREA_LOOKS[value].name }))] },
    {
      key: 'surprise', label: 'Surprises', choices: [
        { value: 'random', label: 'One or two, anywhere' },
        { value: 'never', label: 'None' },
        { value: 'cat', label: 'The cat, soon (in the first area)' },
        { value: 'vacuum', label: 'The robot vacuum, soon' },
        { value: 'sprinklers', label: 'The sprinklers, soon' },
        { value: 'cleaner', label: 'The leaf blower, soon' },
      ],
    },
  ],
  controls: [
    { action: 'Pick your fold (before each race)', keys: 'A and D, or ← and → (or 1 to 4)', pad: 'Left stick, or d-pad ← and →', touch: 'Tap or click one' },
    { action: 'Pick your paper (before each race, just for looks)', keys: 'W and S, or ↑ and ↓', pad: 'Left stick, or d-pad ↑ and ↓', touch: 'Tap or click one' },
    { action: 'Steer', keys: 'A and D, or ← and →', pad: 'Left stick, or d-pad ← and →', touch: 'Thumb joystick (appears where you touch), side to side' },
    { action: 'Nose up to climb, and slow down', keys: 'W or ↑', pad: 'Left stick or d-pad ↑', touch: 'Thumb joystick, up' },
    { action: 'Nose down to go faster', keys: 'S or ↓', pad: 'Left stick or d-pad ↓', touch: 'Thumb joystick, down' },
    { action: 'Throw your sticky note, rubber band or paper clip', keys: 'Space', pad: '✕ (A)', touch: 'Throw button (tap or click it)' },
    { action: 'Boost at the start', keys: 'Point your nose down when the countdown says 1, and hold it', pad: 'Point your nose down when the countdown says 1, and hold it', touch: 'Point your nose down when the countdown says 1, and hold it' },
    { action: 'Easy setting on or off', keys: 'E', pad: '△ (Y)', touch: 'Easy button (tap or click it)' },
    { action: 'Flip up and down', keys: 'F', pad: '□ (X)', touch: 'Flip button (tap or click it)' },
  ],
};
