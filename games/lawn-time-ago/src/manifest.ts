import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'lawn-time-ago',
  name: 'Lawn Time Ago',
  version: pkg.version,
  tagline: 'Race time-traveling lawn mowers through history. What you mow in one age changes the track in the next!',
  emoji: '🌱',
  about:
    'Suburban dads race through history on time-traveling mowers: a ride-on, a push mower, a robot or a goat on wheels. Each lap is a later age on the same track, one of two picked at random: dinosaurs, castles, the Wild West, today and the far future. What gets mowed changes what comes next, and everyone shares one history. Mow the sapling and the shortcut stays open, or leave it and a giant tree blocks the way. Leave the flowers and they become a boost strip. Mow through a hedge, or it grows into a wall. Leave the dinosaur nest or the mystery weed, and see what happens. Drift round corners for a boost, spray your clippings at whoever’s behind you, and pick up each age’s item, from a dinosaur egg to a hover boost. Drive into a spinning box with a lightning bolt on it for a random boost: it might only be a putt-putt, or it might make you a rocket mower. The boxes are somewhere new in every age. Bump your friends into a pond, and cut the most grass for bonus points. When the leader finishes a lap, a time storm sweeps everybody into the next age together. At the end, the history book says who’s to blame.',
  tags: ['Racing', 'Action'],
  colors: ['#a5e05b', '#5a3a9a'],
  added: '2026-12-23',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  options: [
    { key: 'races', label: 'Races', choices: [{ value: '1', label: '1 race (about 8 minutes)' }, { value: '3', label: '3 races, points added up (about 23 minutes)' }] },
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
    // The names and numbers of COURSES. A test checks they match, so the site doesn't have to load the tracks for its game browser.
    { key: 'track', label: 'Track', choices: [{ value: 'random', label: 'Picked at random' }, { value: '0', label: 'Maple Loop' }, { value: '1', label: 'Willow Bend' }] },
  ],
  controls: [
    { action: 'Pick your mower (before the first race)', keys: 'F (the next one)', pad: '□ (X) (the next one)', touch: 'Tap or click one' },
    { action: 'Pick your dad (before the first race)', keys: 'E (the next one)', pad: '○ (B) (the next one)', touch: 'Tap or click one' },
    { action: 'Steer', keys: 'A and D, or ← and →', pad: 'Left stick, or d-pad ← and → (full lock)', touch: 'Left-half thumb joystick (appears where you touch), side to side' },
    { action: 'Go', keys: 'W or ↑', pad: 'R2 (RT), by how far it’s squeezed', touch: 'Automatic on touch' },
    { action: 'Brake, then reverse', keys: 'S or ↓', pad: 'L2 (LT), by how far it’s squeezed', touch: 'Brake button' },
    { action: 'Drift (hold while steering, and let go for a boost)', keys: 'Space', pad: '✕ (A) or R1 (RB)', touch: 'Drift button' },
    { action: 'Spray your clippings behind you', keys: 'F', pad: '□ (X)', touch: 'Mouse: click anywhere. Touch: 🌿 button, which shows how full the bag is' },
    { action: 'Use your item', keys: 'E', pad: '○ (B)', touch: 'Item button, which shows what you have (tap or click it)' },
  ],
};
