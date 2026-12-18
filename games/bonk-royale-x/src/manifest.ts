import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'bonk-royale-x',
  name: 'Bonk Royale X',
  version: pkg.version,
  tagline: 'Bonk Royale HD rebuilt on Babylon.js, with even fancier graphics. Best on a computer.',
  emoji: '💎',
  about:
    'The same first-person battle royale as Bonk Royale, rebuilt on the Babylon.js engine for its best graphics yet: shiny materials, soft shadows in every corner, a sea that mirrors the island, a living sky, swaying trees, and film-like finishing. Drop in, grab the best gear you can find, and stay inside the shrinking zone. Made for computers with a good graphics card; it may run slowly on laptops, phones and tablets.',
  tags: ['Shooter', 'Action'],
  colors: ['#7df9ff', '#2b0b5e'],
  added: '2026-12-17',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // Beta only: the host can force the rare events. Read in server.ts; see testPicks in match.ts.
  // Map comes first: the events that only happen on one map stay hidden until that map is picked.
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
      needs: { key: 'map', values: ['forest'] },
    },
    {
      key: 'night',
      label: 'Nightfall',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['forest'] },
    },
    {
      key: 'mushrooms',
      label: 'Mushrooms',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['forest'] },
    },
    {
      key: 'pigeon',
      label: 'Giant pigeon',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['city'] },
    },
    {
      key: 'pirates',
      label: 'Pirate ship',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['island'] },
    },
    {
      key: 'gnomes',
      label: 'Gnome uprising',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['suburbs'] },
    },
    {
      key: 'tsunami',
      label: 'Tsunami',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['island'] },
    },
    {
      key: 'kraken',
      label: 'Kraken',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['island'] },
    },
    {
      key: 'zoo',
      label: 'Zoo animals',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
      needs: { key: 'map', values: ['suburbs', 'city'] },
    },
    {
      key: 'chickens',
      label: 'Chicken rain',
      choices: [
        { value: 'random', label: 'Random' },
        { value: 'never', label: 'Never' },
        { value: 'always', label: 'Always, soon' },
      ],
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
