import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'neon-aces',
  name: 'Neon Aces',
  version: pkg.version,
  tagline: 'Glowing jets dogfight over a neon grid, under a big striped sun. Shoot bolts of light, launch missiles, and get the most takedowns!',
  emoji: '🌃',
  about:
    'Fly a sleek dark jet with edges that glow in your color, round a neon city at night, and shoot bolts of light at your friends. They take a moment to get there, so aim at the ring in front of a jet. Get enough hits and it breaks into glowing pieces, and 3 seconds later whoever was flying it gets a new one. Shoot for too long and your guns get too hot, so let them cool. Keep somebody in front of you for a moment to lock on, and launch a neon arrowhead that chases them with a ribbon of light behind it. When one’s after you, roll just before it gets there, turn hard, or dodge behind a tower. Boost away, brake to turn tighter, do a barrel roll, fly through the gateways, or loop right over and come out behind whoever was chasing you. Most takedowns in 4 minutes wins. For up to 8, with bots to fill in.',
  tags: ['Action'],
  colors: ['#2b0f63', '#ff5f7e'],
  added: '2027-01-02',
  testOnly: true,
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  controls: [
    { action: 'Fly', keys: 'WASD or arrow keys', pad: 'Left stick', touch: 'Thumb joystick (appears where you touch, on the left)' },
    { action: 'Shoot (hold)', keys: 'Space', pad: 'R2 (RT)', touch: 'Shoot button' },
    { action: 'Launch a missile, once you’re locked on', keys: 'F or Enter', pad: 'R1 (RB)', touch: 'Missile button' },
    { action: 'Boost (hold)', keys: 'Shift', pad: '✕ (A)', touch: 'Boost button' },
    { action: 'Brake, to turn tighter (hold)', keys: 'C', pad: 'L2 (LT)', touch: 'Brake button' },
    { action: 'Roll', keys: 'Q (left) and E (right)', pad: '□ (X) (left) and ○ (B) (right)', touch: 'Roll button, the way you’re steering' },
    { action: 'Loop', keys: 'R', pad: '△ (Y)', touch: 'Loop button' },
    { action: 'Turn up and down round', keys: 'I', pad: 'Share (View)', touch: '“Up climbs” button, top left (tap or click it)' },
  ],
};
