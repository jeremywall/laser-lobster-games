import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'dogfight-club',
  name: 'Dogfight Club',
  version: pkg.version,
  tagline: 'Puppies in goggles fly chubby little planes round sunny islands, with dog bones to shoot and rubber ducks that chase. Most takedowns wins!',
  emoji: '🐶',
  about:
    'Everyone gets a puppy in goggles, a flying cap and a scarf: a beagle, corgi, dalmatian, husky, poodle or pug. Fly its chubby little plane over a sea full of islands, through rock arches and round a giant fire hydrant, and shoot spinning dog bones at your friends. They take a moment to get there, so aim at the ring in front of a plane. Get enough hits and it bursts into confetti, while its puppy waves from under a stripy parachute and pops into a new one. Shoot for too long and your guns get too hot, so let them cool. Keep somebody in front of you for a moment to lock on, and launch a rubber duck on a little rocket that chases them. When one’s after you, roll just before it gets there, turn hard, or dodge behind a hill. Nobody can see you inside a big cloud, but your name and the radar still give you away. Boost away, brake to turn tighter, do a barrel roll, or loop right over and come out behind whoever was chasing you. Most takedowns in 4 minutes wins, while a marching band of puppies plays along. For up to 8, with bots to fill in.',
  tags: ['Action'],
  colors: ['#7fd0ff', '#2f9e4a'],
  added: '2027-01-02',
  testOnly: true,
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  controls: [
    { action: 'Fly', keys: 'WASD or arrow keys', pad: 'Left stick', touch: 'Thumb joystick (appears where you touch, on the left)' },
    { action: 'Shoot (hold)', keys: 'Space', pad: 'R2 (RT)', touch: 'Shoot button' },
    { action: 'Launch a duck, once you’re locked on', keys: 'F or Enter', pad: 'R1 (RB)', touch: 'Duck button' },
    { action: 'Boost (hold)', keys: 'Shift', pad: '✕ (A)', touch: 'Boost button' },
    { action: 'Brake, to turn tighter (hold)', keys: 'C', pad: 'L2 (LT)', touch: 'Brake button' },
    { action: 'Roll', keys: 'Q (left) and E (right)', pad: '□ (X) (left) and ○ (B) (right)', touch: 'Roll button, the way you’re steering' },
    { action: 'Loop', keys: 'R', pad: '△ (Y)', touch: 'Loop button' },
    { action: 'Turn up and down round', keys: 'I', pad: 'Share (View)', touch: '“Up climbs” button, top left (tap or click it)' },
    { action: 'Music: normal, low or off', keys: 'N', pad: 'Click the right stick (R3)', touch: '“Music” button, top left (tap or click it)' },
  ],
};
