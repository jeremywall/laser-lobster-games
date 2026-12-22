import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'grandmas-purse',
  name: 'Grandma’s Purse',
  version: pkg.version,
  tagline: 'Get grabbed by Grandma’s giant hand if you’re what she wants, and stay well away if you’re not!',
  emoji: '👛',
  about:
    'Everyone is a loose item at the bottom of Grandma’s giant purse: a mint, a coin, a button, keys, a lipstick or a stick of gum. You’re something new every round, and each one moves in its own way. Grandma gives three clues about what she wants, and then her enormous hand comes down. If the clues fit you, race for its shadow and shove your way in to be picked. If they don’t, keep out from under it or you’ll be tossed out with a “That’s not it!” Shoving a wrong item into her hand scores too. The host picks whether everyone looks in from above or through the cut-away side.',
  tags: ['Party', 'Action'],
  colors: ['#f29ac0', '#7a2f5d'],
  added: '2026-12-22',
  minPlayers: 2,
  maxPlayers: 8,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  options: [
    {
      key: 'view', label: 'View', choices: [
        { value: 'above', label: 'From above' },
        { value: 'cutaway', label: 'Cutaway (from the side)' },
      ],
    },
    {
      key: 'rounds', label: 'Rounds', choices: [
        { value: '5', label: '5 rounds' },
        { value: '8', label: '8 rounds' },
      ],
    },
  ],
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push), or d-pad (full speed, eight directions)', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Hop', keys: 'Space', pad: '✕ (A)', touch: 'Hop button' },
    { action: 'Shove (the way you’re facing)', keys: 'F, or click', pad: 'R2 (RT) or R1 (RB)', touch: 'Shove button' },
  ],
};
