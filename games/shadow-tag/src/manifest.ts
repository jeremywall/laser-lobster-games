import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'shadow-tag',
  name: 'Shadow Tag',
  version: pkg.version,
  tagline: 'Stomp on everyone else’s shadow, and keep yours away from them!',
  emoji: '👤',
  about:
    'Tag, but you tag people by stomping on their shadow. Everyone hunts at once: hop onto a rival’s shadow to score, and keep your own out of reach. Each round is a whole day somewhere new: the park, the beach or the town square. Shadows start long at sunrise, shrink at noon and stretch out again at sunset, swinging round as the sun crosses the sky. Trees, parasols and buildings make shade that hides your shadow, but only for 3 seconds, and now and then a cloud drifts over and hides everyone’s. Race for power-ups too: an umbrella hides your shadow, Stretch grows everyone else’s, and speedy shoes make you fast. Three rounds, and the most stomps wins. Bots fill in when there aren’t many of you.',
  tags: ['Party', 'Action'],
  colors: ['#ffb347', '#3f8f4a'],
  added: '2026-12-22',
  minPlayers: 2,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  testOptions: [
    {
      key: 'time', label: 'Time of day', choices: [
        { value: 'normal', label: 'Normal' },
        { value: 'morning', label: 'Stuck at morning' },
        { value: 'noon', label: 'Stuck at noon' },
        { value: 'sunset', label: 'Stuck at sunset' },
      ],
    },
    {
      key: 'place', label: 'Place', choices: [
        { value: 'each', label: 'A new one each round' },
        { value: 'park', label: 'Always the park' },
        { value: 'beach', label: 'Always the beach' },
        { value: 'town', label: 'Always the town square' },
      ],
    },
  ],
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push), or d-pad (full speed, eight directions)', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Stomp (where you’re standing)', keys: 'Space, or click', pad: '✕ (A) or R2 (RT)', touch: 'Stomp button' },
  ],
};
