import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'bonk-royale-z',
  name: 'Bonk Royale Z',
  version: pkg.version,
  tagline: 'A high-poly experiment: Bonk Royale, on its way to rounder, more detailed models.',
  emoji: '🔺',
  about:
    'A high-poly experiment: a separate copy of Bonk Royale for trying out rounder, more detailed models. The people and their weapons have had theirs, and the rest is on its way. It plays just like Bonk Royale. Ride in on a giant pigeon, jump off wherever you like with only a squeaky mallet, grab the best guns and gear you can find, float people away with a bubble gun, hide as a bush or a crate, crack open glowing loot boxes, race about in go-karts, golf carts and cars (and bonk people with them), and stay inside the shrinking zone. Vote for a city, an island, the suburbs, a forest, or Neon: an endless 1980s dusk of glowing grids, folded mountains and a strip of very silly shops. Reload, and look for ammo boxes when you\'re running low, or have the host pick endless ammo. Play for yourself, or have the host pick pairs, two big teams, or everyone against the bots, and get your friends back up when they\'re knocked down. The last lobster standing wins. The graphics suit your device: glowing lights, soft shadows and swaying trees on a strong computer, and a lighter look that runs smoothly on Chromebooks and phones. Change it with the Quality button.',
  tags: ['Shooter', 'Action'],
  colors: ['#3dffb0', '#0b2f5e'],
  added: '2026-12-31',
  minPlayers: 1,
  maxPlayers: 8,
  // An experiment, only on the beta site (see DESIGN.md).
  testOnly: true,
  bots: true,
  sound: true,
  // Read by botSkillOf in bot.ts. Normal is first because the first choice is the default.
  options: [
    {
      key: 'botSkill',
      label: 'Bot skill',
      choices: [
        { value: 'normal', label: 'Normal' },
        { value: 'easy', label: 'Easy' },
        { value: 'hard', label: 'Hard' },
      ],
    },
    // Read by ammoModeOf in ammo.ts.
    {
      key: 'ammo',
      label: 'Ammo',
      choices: [
        { value: 'limited', label: 'Limited' },
        { value: 'endless', label: 'Endless' },
      ],
    },
    // Read by teamModeOf in teams.ts.
    {
      key: 'teams',
      label: 'Teams',
      choices: [
        { value: 'none', label: 'Everyone for themselves' },
        { value: 'pairs', label: 'Pairs' },
        { value: 'two', label: 'Two big teams' },
        { value: 'bots', label: 'Everyone vs bots' },
      ],
    },
  ],
  // Beta only: the host can turn the storm off and force the rare events. Read in server.ts; see testPicks in match.ts.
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
        { value: 'neon', label: 'Neon' },
      ],
    },
    {
      key: 'storm',
      label: 'Storm',
      choices: [
        { value: 'normal', label: 'Normal' },
        { value: 'off', label: 'Off, and no time limit' },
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
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Aim', pad: 'Right stick (slower while zoomed)', touch: 'Mouse: click the game to lock the pointer, then move it (Esc lets go; if the browser won\'t lock, drag). Touch: drag anywhere outside the joystick' },
    { action: 'Fire, or swing the mallet', keys: 'F or Enter (hold)', pad: 'R2 (RT) (hold)', touch: 'Mouse: left button (hold). Touch: Fire button (hold)' },
    { action: 'Zoom (sniper scope; with other weapons in 3rd person, in over your shoulder)', keys: 'Z (hold)', pad: 'L2 (LT) (hold)', touch: 'Mouse: right button (hold)' },
    { action: 'Aim steadier (gun up, half-speed walk)', pad: 'L2 (LT) (hold)' },
    { action: 'Jump, and jump off the giant pigeon at the start', keys: 'Space', pad: '✕ (A)', touch: 'Jump button' },
    { action: 'Sprint', keys: 'Hold Left Shift, or double-tap W or ↑ and keep holding it', pad: 'L3 (click left stick); stays on until you stop moving, fire, aim or the bar runs out', touch: 'Touch: push the joystick right out to the edge of its circle' },
    { action: 'Slide (while sprinting; again to cancel)', keys: 'C', pad: 'R3 (click right stick) or ○ (B)', touch: 'Touch: Slide button (shows while you sprint)' },
    { action: 'Pick a weapon (1 is the mallet)', keys: '1–6', touch: 'Tap or click a weapon slot' },
    { action: 'Swap weapon', keys: 'Q and E', pad: 'L1 (LB) and R1 (RB), or d-pad ← and →', touch: 'Mouse: wheel (while locked). Touch: Swap button' },
    { action: 'Reload (with limited ammo; an empty gun does it by itself)', keys: 'R', pad: '□ (X), when you\'re not next to a loot box or a vehicle (as a passenger, tap it)', touch: 'Touch: tap your ammo, by the Fire button' },
    { action: 'Use: open the loot box you\'re next to', keys: 'G (hold)', pad: '□ (X) (hold)', touch: 'Touch: Open button (hold; shows while you\'re next to one)' },
    { action: 'Get in the vehicle you\'re next to, and out again', keys: 'G (hold)', pad: '□ (X) (hold)', touch: 'Touch: Drive or Hop in, and Get out buttons (hold; Drive and Hop in show while you\'re next to one)' },
    { action: 'Passenger: take the wheel, once the driver\'s gone', keys: 'G (hold)', pad: '□ (X) (hold)', touch: 'Touch: Take over button (hold)' },
    { action: 'Passenger: look around, shoot, reload and swap', keys: 'As on foot', pad: 'As on foot', touch: 'As on foot' },
    { action: 'Drive: steer, go, and brake or back up', keys: 'WASD or arrows (W or ↑ goes, S or ↓ brakes and then backs up)', pad: 'Left stick; or R2 (RT) goes and L2 (LT) brakes and then backs up', touch: 'Left-half thumb joystick' },
    { action: 'Drive: look around (it swings back behind you)', pad: 'Right stick', touch: 'Mouse (locked) or drag' },
    { action: 'Drive, or passenger: honk', keys: 'Space', pad: '✕ (A)', touch: 'Honk button (the Jump button, renamed)' },
    { action: 'Hide: turn into the disguise you carry (stand still)', keys: 'T', pad: 'D-pad ↓', touch: 'Touch: Hide button (shows while you have a disguise)' },
    { action: 'Get a teammate who\'s down back up (with teams)', keys: 'Stand beside them for 3 s', pad: 'Stand beside them for 3 s', touch: 'Stand beside them for 3 s' },
    { action: '1st or 3rd person view', keys: 'V', pad: '△ (Y)', touch: '"View" button, bottom left' },
    { action: 'Swap shoulders (3rd person)', keys: 'X' },
    { action: 'Easy controls on or off', touch: '"Easy controls" button, bottom left' },
    { action: 'Quality: Auto, Low, Medium, High', pad: 'Share (Create; Back or View on Xbox)', touch: '"Quality" button, bottom left' },
    { action: 'Switch to Auto quality (only while "Running slow? Try Auto quality" shows)', keys: 'Y', pad: 'Options (Menu on Xbox)', touch: '"Use Auto" button, at the top' },
    { action: 'Open or close the dance wheel', keys: 'B', pad: 'D-pad ↑ (opens)', touch: '💃 button (shows while you can dance)' },
    { action: 'Pick a dance (wheel open)', keys: '1–4 (Q and E pick 4 and 2)', pad: 'D-pad ↑ → ↓ ← pick 1 to 4 (L1 and R1 pick 4 and 2)', touch: 'Tap or click a dance' },
    { action: 'Map vote: move along the maps', keys: '← and →, or Q and E', pad: 'L1 (LB) and R1 (RB), or d-pad ← and →' },
    { action: 'Map vote: vote', keys: 'Enter or Space for the one picked, or 1–6 for that map', pad: '✕ (A)', touch: 'Tap or click a map card' },
    { action: 'Watch someone else (knocked out in a solo game)', keys: 'Space, E, F or Enter', pad: '✕ (A), R1 (RB), d-pad → or R2 (RT)', touch: 'Jump button, or fire' },
    { action: 'Ghost: float around', keys: 'WASD or arrows', pad: 'Left stick', touch: 'Left-half thumb joystick' },
    { action: 'Ghost: look around', pad: 'Right stick', touch: 'Mouse (locked) or drag' },
    { action: 'Ghost: float up', keys: 'Space (hold)', pad: '✕ (A) (hold)', touch: 'Up button (the Jump button, renamed) (hold)' },
    { action: 'Ghost: float down', keys: 'C or Shift (hold)', pad: '○ (B) (hold)', touch: 'Down button (hold)' },
    { action: 'Ghost: drop a gift', keys: 'G or R', pad: '□ (X)', touch: '🎁 Gift button' },
    { action: 'Ghost: slime someone', keys: 'Fly into them', pad: 'Fly into them', touch: 'Fly into them' },
  ],
};
