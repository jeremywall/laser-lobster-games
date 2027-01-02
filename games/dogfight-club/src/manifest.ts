import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'dogfight-club',
  name: 'Dogfight Club',
  version: pkg.version,
  tagline: 'Puppies in goggles fly chubby little planes round sunny islands. Roll, loop, boost and skim the waves with your friends!',
  emoji: '🐶',
  about:
    'Fly a chubby little plane with a puppy at the controls, over a sea full of islands. Point where you want to go and it banks by itself. Boost past your friends, brake to turn tighter, do a barrel roll, or loop right over and come out behind whoever was chasing you. Go through the rock arches, round the hot-air balloons and between the sea stacks: if you touch one you just skim off. For now it’s 4 minutes of free flying for up to 8, with no score. The dog bones and rubber ducks are on their way!',
  tags: ['Action'],
  colors: ['#7fd0ff', '#2f9e4a'],
  added: '2027-01-02',
  testOnly: true,
  minPlayers: 1,
  maxPlayers: 8,
  controls: [
    { action: 'Fly', keys: 'WASD or arrow keys', pad: 'Left stick', touch: 'Thumb joystick (appears where you touch, on the left)' },
    { action: 'Boost (hold)', keys: 'Shift', pad: '✕ (A)', touch: 'Boost button' },
    { action: 'Brake, to turn tighter (hold)', keys: 'C', pad: 'L2 (LT)', touch: 'Brake button' },
    { action: 'Roll', keys: 'Q (left) and E (right)', pad: '□ (X) (left) and ○ (B) (right)', touch: 'Roll button, the way you’re steering' },
    { action: 'Loop', keys: 'R', pad: '△ (Y)', touch: 'Loop button' },
    { action: 'Turn up and down round', keys: 'I', pad: 'Share (View)', touch: '“Up climbs” button, top left (tap or click it)' },
  ],
};
