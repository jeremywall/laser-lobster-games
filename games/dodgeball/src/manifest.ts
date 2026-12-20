import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'dodgeball',
  name: 'Dodgeball',
  version: pkg.version,
  tagline: 'Fast, silly team dodgeball in a school gym: throw, catch, duck and dive.',
  emoji: '🔴',
  about:
    'Red against Blue across the center line of a bright school gym, 2v2, 3v3 or 4v4, with bots filling every spot nobody takes. The host picks whether the center line is a wall nobody can cross (the kid-friendly default) or puts you out for crossing it. Hit someone with a ball before it bounces and they\'re out. Catch one thrown at you and the thrower is out instead, and a teammate comes back in. Duck, dive and dodge, and knock out the whole other team to win the round. The host also picks the match length (best of 5, best of 3 or a single round) and whether rounds last 90 seconds or 3 minutes.',
  tags: ['Sports', 'Party'],
  colors: ['#ff5a4e', '#2d5fb8'],
  added: '2026-12-20',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  options: [
    {
      key: 'teamSize', label: 'Team size', choices: [
        { value: '2', label: '2v2', players: 4 },
        { value: '3', label: '3v3', players: 6 },
        { value: '4', label: '4v4', players: 8 },
      ],
    },
    {
      key: 'line', label: 'Center line', choices: [
        { value: 'wall', label: '🧱 Wall: can\'t cross it (kid-friendly)' },
        { value: 'out', label: '❌ Out: crossing it puts you out (classic)' },
      ],
    },
    {
      key: 'rounds', label: 'Rounds', choices: [
        { value: '5', label: 'Best of 5' },
        { value: '3', label: 'Best of 3' },
        { value: '1', label: '1 round' },
      ],
    },
    {
      key: 'timer', label: 'Round timer', choices: [
        { value: '90', label: '90 seconds' },
        { value: '180', label: '3 minutes' },
      ],
    },
  ],
  testOptions: [
    { key: 'bots', label: 'Bots', choices: [{ value: 'normal', label: 'Normal' }, { value: 'noThrow', label: 'Never throw (for practicing catches)' }] },
    { key: 'rush', label: 'Opening rush', choices: [{ value: 'normal', label: 'Normal' }, { value: 'off', label: 'Off (on Out, the line counts from the start)' }] },
    { key: 'holding', label: 'Start holding a ball', choices: [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Every player starts holding one' }] },
  ],
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick, or d-pad', touch: 'Drag on the left half: a joystick appears where you touch' },
    { action: 'Aim (locks onto the opponent nearest your aim)', keys: 'Mouse', pad: 'Right stick (at rest: the nearest opponent in front)', touch: 'Automatic: the nearest opponent in front of you' },
    { action: 'Pick up a ball', keys: 'Walk over it', pad: 'Walk over it', touch: 'Walk over it' },
    { action: 'Throw: tap for a quick throw, hold for a fastball', keys: 'Left click or Space', pad: 'R2 (RT)', touch: 'Throw button' },
    { action: 'Catch (a short window: mistime it and you\'re open)', keys: 'Right click or E', pad: 'L2 (LT)', touch: 'Catch button' },
    { action: 'Dodge: a quick dive sideways', keys: 'Shift (the way you\'re moving)', pad: '○ (B) (the way you\'re moving)', touch: 'Swipe sideways on the right half' },
    { action: 'Duck (hold)', keys: 'C or Ctrl', pad: '✕ (A)', touch: 'Duck button' },
    { action: 'Glance back at your own half (hold)', keys: 'Q', pad: 'Click the right stick (R3)', touch: '"Behind" button' },
    { action: 'Quality: Auto, Low, Medium, High', pad: 'Share (View)', touch: '"Quality" button, top left (bottom middle on touch)' },
  ],
};
