import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'dogfight-club',
  name: 'Dogfight Club',
  version: pkg.version,
  tagline: 'Puppies in goggles fly chubby little planes round sunny islands, shooting dog bones. Most takedowns wins!',
  emoji: '🐶',
  about:
    'Fly a chubby little plane with a puppy at the controls, over a sea full of islands, and shoot spinning dog bones at your friends. They take a moment to get there, so aim at the ring in front of a plane. Get enough hits and it bursts into confetti, while its puppy floats down under a parachute and pops into a new one. Shoot for too long and your guns get too hot, so let them cool. Boost away, brake to turn tighter, do a barrel roll, or loop right over and come out behind whoever was chasing you. Most takedowns in 4 minutes wins. For up to 8. The rubber ducks are on their way!',
  tags: ['Action'],
  colors: ['#7fd0ff', '#2f9e4a'],
  added: '2027-01-02',
  testOnly: true,
  minPlayers: 1,
  maxPlayers: 8,
  controls: [
    { action: 'Fly', keys: 'WASD or arrow keys', pad: 'Left stick', touch: 'Thumb joystick (appears where you touch, on the left)' },
    { action: 'Shoot (hold)', keys: 'Space', pad: 'R2 (RT)', touch: 'Shoot button' },
    { action: 'Boost (hold)', keys: 'Shift', pad: '✕ (A)', touch: 'Boost button' },
    { action: 'Brake, to turn tighter (hold)', keys: 'C', pad: 'L2 (LT)', touch: 'Brake button' },
    { action: 'Roll', keys: 'Q (left) and E (right)', pad: '□ (X) (left) and ○ (B) (right)', touch: 'Roll button, the way you’re steering' },
    { action: 'Loop', keys: 'R', pad: '△ (Y)', touch: 'Loop button' },
    { action: 'Turn up and down round', keys: 'I', pad: 'Share (View)', touch: '“Up climbs” button, top left (tap or click it)' },
  ],
};
