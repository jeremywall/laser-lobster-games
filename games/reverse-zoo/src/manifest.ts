import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'reverse-zoo',
  name: 'Reverse Zoo',
  version: pkg.version,
  tagline: 'The animals run the zoo, and you’re the one behind the glass!',
  emoji: '🥜',
  about:
    'The animals run the zoo, and you’re the one they came to see. The sign on your room says what humans do, and the animals have it hilariously wrong: “Humans dance with their lamps.” So grab a lamp and dance! The first to do what the sign says gets a burst of peanuts, and more keep coming to everyone who keeps it up. There are never enough lamps to go round, though, so shove someone to make them drop theirs, and dive in and steal their peanuts while you’re at it. Watch out for the gorilla zookeeper, though: he tidies up the props, and anyone he sees shoving gets a time-out. A monkey swaps signs, feeding time is disgusting, and on the last day the gorilla might drop his keys. Each day you’re in the living room or the office, the signs get stranger, and some need a partner. The most peanuts wins, and they’ll sell a toy of the winner in the gift shop. Bots fill in, so you can play on your own.',
  tags: ['Party', 'Action'],
  colors: ['#ffcf5c', '#2f7d6b'],
  added: '2026-12-22',
  minPlayers: 2,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  options: [
    {
      key: 'days', label: 'Days', choices: [
        { value: '3', label: '3 days' },
        { value: '5', label: '5 days' },
      ],
    },
    // Read by botSkillOf in bot.ts. Normal is first because the first choice is the default.
    {
      key: 'botSkill', label: 'Bot skill', choices: [
        { value: 'normal', label: 'Normal' },
        { value: 'easy', label: 'Easy' },
        { value: 'hard', label: 'Hard' },
      ],
    },
  ],
  testOptions: [
    {
      key: 'trouble', label: 'Trouble', choices: [
        { value: 'normal', label: 'Normal' },
        { value: 'all', label: 'All of it, every day' },
      ],
    },
    {
      key: 'room', label: 'Room', choices: [
        { value: 'random', label: 'Random each day' },
        { value: 'living', label: 'Living room' },
        { value: 'office', label: 'Office' },
      ],
    },
    {
      key: 'signs', label: 'Signs', choices: [
        { value: 'normal', label: 'Normal' },
        { value: 'strange', label: 'The strangest, every day' },
      ],
    },
  ],
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push)', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Grab or put down', keys: 'E', pad: '□ (X)', touch: 'Grab button' },
    { action: 'Eat at feeding time (beside the trough)', keys: 'E (hold)', pad: '□ (X) (hold)', touch: 'Grab button (hold)' },
    { action: 'Shove (the way you’re facing)', keys: 'F, or click', pad: 'R2 (RT) or R1 (RB)', touch: 'Shove button' },
    { action: 'Sit', keys: '1', pad: 'D-pad left', touch: 'Sit picture button' },
    { action: 'Jump (hold)', keys: '2', pad: '✕ (A)', touch: 'Jump picture button' },
    { action: 'Dance', keys: '3', pad: 'D-pad right', touch: 'Dance picture button' },
    { action: 'Wave', keys: '4', pad: 'D-pad up', touch: 'Wave picture button' },
    { action: 'Lie down', keys: '5', pad: 'D-pad down', touch: 'Lie down picture button' },
  ],
};
