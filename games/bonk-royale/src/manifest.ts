import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'bonk-royale',
  name: 'Bonk Royale',
  version: pkg.version,
  tagline: 'Drop in, grab gear, and be the last one standing. Ammo never runs out!',
  emoji: '🎯',
  about:
    'A first-person battle royale. Drop in, grab the best gear you can find, and stay inside the shrinking zone. The last lobster standing wins, and your ammo never runs out.',
  tags: ['Shooter', 'Action'],
  colors: ['#ff8a3d', '#5b1d7a'],
  added: '2026-12-14',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // Beta only: the host can force the rare events. Read in server.ts; see testPicks in match.ts.
  testOptions: [
    {
      key: 'map',
      label: 'Map',
      choices: [
        { value: 'vote', label: 'Normal vote' },
        { value: 'city', label: 'City' },
        { value: 'island', label: 'Island' },
        { value: 'suburbs', label: 'Suburbs' },
        { value: 'forest', label: 'Forest' },
      ],
    },
    {
      key: 'ufos',
      label: 'UFOs',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: '1', label: 'Always, 1 UFO, soon' },
        { value: '2', label: 'Always, 2 UFOs, soon' },
        { value: '3', label: 'Always, 3 UFOs, soon' },
      ],
    },
    {
      key: 'sasquatch',
      label: 'Sasquatch',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['forest'], note: 'Only on the Forest. Pick Forest as the map to be sure.' },
    },
    {
      key: 'pigeon',
      label: 'Giant pigeon',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['city'], note: 'Only in the City. Pick City as the map to be sure.' },
    },
    {
      key: 'pirates',
      label: 'Pirate ship',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['island'], note: 'Only on the Island. Pick Island as the map to be sure.' },
    },
    {
      key: 'gnomes',
      label: 'Gnome uprising',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['suburbs'], note: 'Only in the Suburbs. Pick Suburbs as the map to be sure.' },
    },
    {
      key: 'tsunami',
      label: 'Tsunami',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['island'], note: 'Only on the Island. Pick Island as the map to be sure.' },
    },
    {
      key: 'disco',
      label: 'Disco storm',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
    },
    {
      key: 'gravity',
      label: 'Low gravity',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
    },
  ],
};
