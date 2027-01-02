import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AWARD_LOOKS, newTally, pickAwards } from '../src/awards.ts';
import { Bot, TEAM_FAR } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { GHOST_DELAY, GIFT_HEAL, giftToast } from '../src/ghost.ts';
import { manifest } from '../src/manifest.ts';
import { GAME_SECONDS, Match } from '../src/match.ts';
import { MALLET, MAX_HP, WEAPONS } from '../src/shared.ts';
import type { WeaponId } from '../src/shared.ts';
import {
  areMates, DOWN_SECONDS, drawTeams, HELP_HP, HELP_REACH, HELP_SECONDS, TEAM_GIFT, TEAM_MODES, teamLook, teamModeOf, teamsOffText,
} from '../src/teams.ts';
import type { TeamMode } from '../src/teams.ts';
import { fillGuns, giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A fight on an empty field, with each of these teams' players on it. Everyone's far apart, and there are no surprises. */
function fight(teams: string[][], limited: 'limited' | 'endless' = 'limited') {
  const match = new Match(teams.flat(), seeded(1), {}, limited, 'two');
  teams.forEach((ids, team) => { for (const id of ids) who(match, id).team = team; });
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = match.discoAt = match.lowGravityAt = match.pigeonAt = match.zooAt = Infinity;
  Object.assign(match.arena!, { boxes: [], trees: [], hills: [], valleys: [], pickups: [], loot: [], pads: [] });
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  match.players.forEach((p, i) => put(match, p.id, -60 + i * 20, 40));
  return match;
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
function put(match: Match, id: string, x: number, z: number) {
  Object.assign(who(match, id), { x, z, y: 0, vy: 0, gliding: false, past: [], lows: [], forms: [] });
}
function hold(match: Match, id: string, aim: [number, number], seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.input(id, [0, 0], aim, true, 0, 0);
    match.tick();
  }
}
function arm(match: Match, id: string, weapon: WeaponId) {
  const p = who(match, id);
  p.owned |= 1 << WEAPONS.indexOf(weapon);
  p.weapon = WEAPONS.indexOf(weapon);
  fillGuns([p]);
}
const hit = (match: Match, id: string, by: string, amount = 500) => match['hurt'](who(match, id), amount, by, 1);

const sizes = (teams: Map<string, number>) => {
  const count = new Map<number, number>();
  for (const t of teams.values()) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.values()].sort();
};
const on = (teams: Map<string, number>, team: number) => [...teams].filter(([, t]) => t === team).map(([id]) => id);

test('the lobby offers the four choices, and starts on everyone for themselves', () => {
  const option = manifest.options!.find((o) => o.key === 'teams')!;
  assert.equal(option.label, 'Teams');
  assert.deepEqual(option.choices.map((c) => c.value), TEAM_MODES.map((t) => t.mode));
  assert.equal(option.choices[0]!.label, 'Everyone for themselves');
  assert.equal(teamModeOf({ teams: 'pairs' }), 'pairs');
  assert.equal(teamModeOf({}), 'none');
  assert.equal(teamModeOf({ teams: 'nonsense' }), 'none');
});

test('pairs put people together before bots, and an odd one out plays alone', () => {
  const orders = new Set<string>();
  for (let seed = 1; seed < 40; seed++) {
    const four = drawTeams('pairs', ['a', 'x', 'b', 'y'], new Set(['x', 'y']), seeded(seed))!;
    assert.equal(four.get('a'), four.get('b'), 'the two people are together');
    assert.equal(four.get('x'), four.get('y'));
    const three = drawTeams('pairs', ['a', 'b', 'c', 'x'], new Set(['x']), seeded(seed))!;
    assert.deepEqual(sizes(three), [2, 2]);
    assert.ok(on(three, three.get('x')!).length === 2, 'a bot fills the empty place');
    const five = drawTeams('pairs', ['a', 'b', 'c', 'd', 'e'], new Set(), seeded(seed))!;
    assert.deepEqual(sizes(five), [1, 2, 2]);
    orders.add(JSON.stringify([...five].sort()));
  }
  assert.ok(orders.size > 5, 'drawn at random');
});

test('two big teams split the people evenly, and bots fill them up', () => {
  for (let seed = 1; seed < 40; seed++) {
    const eight = drawTeams('two', ['a', 'b', 'c', 'w', 'x', 'y', 'z', 'v'], new Set(['v', 'w', 'x', 'y', 'z']), seeded(seed))!;
    assert.deepEqual(sizes(eight), [4, 4]);
    const people = [0, 1].map((t) => on(eight, t).filter((id) => 'abc'.includes(id)).length).sort();
    assert.deepEqual(people, [1, 2]);
    assert.deepEqual(sizes(drawTeams('two', ['a', 'b', 'c', 'd', 'e'], new Set(), seeded(seed))!), [2, 3]);
  }
});

test('everyone vs bots, and choices that can\'t work', () => {
  const teams = drawTeams('bots', ['a', 'x', 'b'], new Set(['x']), seeded(3))!;
  assert.deepEqual([teams.get('a'), teams.get('b'), teams.get('x')], [0, 0, 1]);
  assert.equal(drawTeams('bots', ['a', 'b', 'c'], new Set(), seeded(3)), null, 'no bots');
  assert.equal(drawTeams('pairs', ['a', 'b'], new Set(), seeded(3)), null, 'only one pair');
  for (const { mode } of TEAM_MODES) assert.equal(drawTeams(mode, ['a'], new Set(), seeded(3)), null, 'on your own');

  const match = new Match(['a', 'b', 'c'], seeded(1), {}, 'limited', 'bots');
  assert.equal(match.teamed, false);
  assert.deepEqual(match.view().teams, { mode: 'bots', off: true });
  assert.ok(match.players.every((p) => p.team === -1));
  assert.match(teamsOffText('bots'), /bot.*everyone for themselves/);
  assert.deepEqual(new Match(['a', 'b', 'x'], seeded(1), {}, 'limited', 'bots', ['x']).view().teams, { mode: 'bots', off: false });
});

test('without teams nothing changes: the same rolls, straight out at 0 health, and no team anywhere', () => {
  const plain = new Match(['a', 'b', 'c'], seeded(5));
  const none = new Match(['a', 'b', 'c'], seeded(5), {}, 'limited', 'none');
  for (const m of [plain, none]) m.useMap('forest', 3);
  assert.deepEqual(plain.view(), none.view());
  assert.equal(plain.view().teams, null);
  while (plain.phase !== 'play') plain.tick();
  hit(plain, 'a', 'b');
  const a = plain.view().players[0]!;
  assert.deepEqual([a.alive, a.down, a.place, a.team], [false, 0, 3, -1]);
  hit(plain, 'b', 'c');
  plain.tick();
  assert.deepEqual(plain.winnerIds(), ['c']);
});

test('teammates can\'t hurt each other with any weapon, and shots go past them', () => {
  for (const weapon of ['mallet', 'smg', 'shotgun', 'sniper', 'rpg', 'bubble', 'flame'] as const) {
    const match = fight([['a', 'b'], ['c', 'd']]);
    const far = weapon === 'mallet' ? 1.2 : 6;
    put(match, 'a', 0, 0);
    put(match, 'b', 0, far);
    put(match, 'c', 0, far + (weapon === 'mallet' ? 0.6 : 4));
    arm(match, 'a', weapon);
    hold(match, 'a', [0, weapon === 'rpg' ? -0.05 : 0], 0.9);
    const [b, c] = [who(match, 'b'), who(match, 'c')];
    assert.equal(b.hp, MAX_HP, `${weapon} hurt a teammate`);
    assert.equal(b.caught, null, `${weapon} caught a teammate`);
    assert.ok(Math.hypot(b.x, b.z - far) < 0.01, `${weapon} moved a teammate`);
    assert.ok(c.hp < MAX_HP || c.caught || c.falling, `${weapon} didn't reach the other team`);
  }
});

test('at 0 health with a teammate standing you are knocked down: nothing hits you, and you keep your things', () => {
  const match = fight([['a', 'b'], ['c', 'd']]);
  put(match, 'c', -60, 30);
  hit(match, 'a', 'c');
  const down = match.view().players.find((p) => p.id === 'a')!;
  assert.deepEqual([down.alive, down.down, down.hp, down.place, down.ghost], [false, DOWN_SECONDS, 0, 0, false]);
  assert.deepEqual(match.view().downs, [['c', 'a', 1]]);
  assert.equal(match.view().outs.length, 0);
  assert.equal(who(match, 'c').kills, 0, 'not a knockout yet');
  assert.equal(match.drops.length, 0);
  // Shots, blasts, the zone and creatures all leave them be.
  arm(match, 'c', 'rpg');
  hold(match, 'c', [0, -0.1], 2);
  match['hurt'](who(match, 'a'), 50, 'alien', -1);
  const a = who(match, 'a');
  assert.ok(a.down);
  assert.equal(a.hp, 0);
  assert.ok(Math.hypot(a.x + 60, a.z - 40) < 0.01, 'and they stay put');
  match.input('a', [0, 1], [0, 0], true, 0, 0);
  match.jump('a');
  run(match, 0.5);
  assert.ok(Math.hypot(a.x + 60, a.z - 40) < 0.01, 'they can\'t walk');
  assert.ok(a.owned & (1 << WEAPONS.indexOf('smg')));
});

test('someone knocked down in the air falls to the ground, and in a bubble is let out of it', () => {
  const match = fight([['a', 'b'], ['c']]);
  Object.assign(who(match, 'a'), { y: 15, gliding: true });
  hit(match, 'a', 'c');
  run(match, 3);
  assert.equal(who(match, 'a').y, 0);
});

test('a teammate beside you for 3 seconds gets you up with 30 health; stepping away starts it over', () => {
  const match = fight([['a', 'b'], ['c', 'd']]);
  hit(match, 'a', 'c');
  const a = who(match, 'a');
  put(match, 'b', a.x + HELP_REACH - 0.5, a.z);
  run(match, HELP_SECONDS - 0.5);
  const view = match.view().players[0]!;
  assert.equal(view.helper, 'b');
  assert.ok(view.help > 0.7 && view.help < 0.95, `${view.help}`);
  put(match, 'b', a.x + HELP_REACH + 1, a.z);
  run(match, 0.1);
  assert.equal(match.view().players[0]!.help, 0);
  // Someone from the other team doesn't count.
  put(match, 'c', a.x, a.z + 1);
  run(match, HELP_SECONDS + 0.5);
  assert.ok(a.down);
  put(match, 'b', a.x + 1, a.z);
  let ups: [string, string][] = [];
  for (let i = 0; i < HELP_SECONDS * 20 + 2 && ups.length === 0; i++) {
    match.tick();
    ups = match.view().ups;
  }
  assert.deepEqual(ups, [['b', 'a']]);
  assert.deepEqual([a.alive, a.down, a.hp, a.by], [true, false, HELP_HP, '']);
  assert.equal(who(match, 'b').tally.helped, 1);
  hit(match, 'a', 'c', 10);
  assert.equal(a.hp, HELP_HP - 10, 'and they can be hurt again');
});

test('someone in disguise has to come out of it to help', () => {
  const match = fight([['a', 'b'], ['c', 'd']]);
  hit(match, 'a', 'c');
  const a = who(match, 'a');
  put(match, 'b', a.x + 1.5, a.z);
  who(match, 'b').disguise = 'bush';
  match.hide('b');
  run(match, HELP_SECONDS + 0.5);
  assert.ok(who(match, 'b').hiding);
  assert.deepEqual([a.down, a.helper], [true, '']);
  match['unhide'](who(match, 'b'));
  run(match, HELP_SECONDS + 0.1);
  assert.ok(a.alive);
});

test('the clock stops while someone helps, and after 20 seconds without it you are out, and a ghost', () => {
  const match = fight([['a', 'b'], ['c', 'd']]);
  hit(match, 'a', 'c');
  const a = who(match, 'a');
  run(match, DOWN_SECONDS - 1);
  put(match, 'b', a.x + 1, a.z);
  run(match, 1.5);
  assert.ok(a.down, 'still waiting, because someone is helping');
  put(match, 'b', a.x + 30, a.z);
  run(match, 1.2);
  assert.equal(a.down, false);
  assert.equal(a.alive, false);
  assert.equal(who(match, 'c').kills, 1, 'whoever knocked them down gets the knockout');
  assert.ok(match.drops.length >= 2, 'they drop their gun and some health');
  assert.equal(match.view().players[0]!.place, 0, 'their team is still in');
  run(match, GHOST_DELAY + 0.1);
  assert.ok(a.ghost);
});

test('a whole team down is out at once, and the last team standing wins, everyone on it', () => {
  const match = fight([['a', 'b'], ['c', 'd'], ['e', 'f']]);
  hit(match, 'c', 'a');
  assert.ok(who(match, 'c').down);
  hit(match, 'd', 'b');
  for (const id of ['c', 'd']) assert.deepEqual([who(match, id).alive, who(match, id).down, who(match, id).place], [false, false, 3], id);
  assert.deepEqual([who(match, 'a').kills, who(match, 'b').kills], [1, 1]);
  match.tick();
  assert.equal(match.phase, 'play');
  // One of the winners is out for good before the end.
  hit(match, 'a', 'e');
  run(match, DOWN_SECONDS + 0.2);
  assert.equal(match.phase, 'play');
  hit(match, 'e', 'b');
  hit(match, 'f', 'b');
  match.tick();
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['a', 'b']);
  assert.deepEqual(match.players.map((p) => p.place), [1, 1, 3, 3, 2, 2]);
});

test('winners still down when it ends get up to celebrate', () => {
  const match = fight([['a', 'b'], ['c']]);
  hit(match, 'a', 'c');
  hit(match, 'c', 'b');
  match.tick();
  assert.equal(match.phase, 'done');
  assert.ok(who(match, 'a').alive);
  assert.deepEqual(match.winnerIds(), ['a', 'b']);
});

test('an uneven team of one is out straight away', () => {
  const match = fight([['a', 'b'], ['c', 'd'], ['e']]);
  hit(match, 'e', 'a');
  assert.deepEqual([who(match, 'e').down, who(match, 'e').place], [false, 3]);
});

test('teams that all go out together share it', () => {
  const match = fight([['a', 'b'], ['c']]);
  hit(match, 'c', 'a');
  hit(match, 'a', 'c');
  hit(match, 'b', 'c');
  match.tick();
  assert.deepEqual(match.winnerIds(), ['a', 'b', 'c']);
});

test('when time runs out, each team\'s health, shield and armor are added up', () => {
  const match = fight([['a', 'b'], ['c', 'd'], ['e', 'f']]);
  Object.assign(who(match, 'a'), { hp: 60 });
  Object.assign(who(match, 'b'), { hp: 50 });
  Object.assign(who(match, 'c'), { hp: 100, shield: 20 });
  hit(match, 'd', 'a');
  Object.assign(who(match, 'd'), { armor: 50 });
  Object.assign(who(match, 'e'), { hp: 40 });
  Object.assign(who(match, 'f'), { hp: 40 });
  match['phaseEnds'] = match.now + 0.04;
  match.tick();
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['c', 'd'], 'someone down adds nothing');
  assert.deepEqual(match.players.map((p) => p.place), [2, 2, 1, 1, 3, 3]);
  assert.ok(GAME_SECONDS > 0);
});

test('when the last one standing on a team leaves, the rest of it is out', () => {
  const match = fight([['a', 'b'], ['c', 'd'], ['e', 'f']]);
  hit(match, 'a', 'c');
  match.leave('b');
  match.tick();
  assert.deepEqual([who(match, 'a').down, who(match, 'a').place], [false, 3]);
  assert.equal(match.phase, 'play');
});

test('ghosts only slime the other teams, and their gifts are worth more to their own', () => {
  const match = fight([['a', 'b', 'e'], ['c', 'd']]);
  hit(match, 'a', 'c');
  run(match, DOWN_SECONDS + GHOST_DELAY + 0.2);
  const a = who(match, 'a');
  assert.ok(a.ghost);
  const touch = (id: string) => {
    const p = who(match, id);
    Object.assign(a, { x: p.x, y: p.y + 1, z: p.z, slimeAt: 0 });
    match.tick();
    return match.view().slimes;
  };
  assert.deepEqual(touch('b'), []);
  assert.deepEqual(touch('c'), [['a', 'c']]);

  for (const [id, heals] of [['b', GIFT_HEAL * TEAM_GIFT], ['d', GIFT_HEAL]] as const) {
    const p = who(match, id);
    p.hp = 20;
    Object.assign(a, { x: p.x, y: 1, z: p.z, giftAt: 0 });
    match.gift('a');
    run(match, 1);
    assert.equal(p.hp, 20 + heals, id);
  }
  assert.match(giftToast(0, 'Ann', TEAM_GIFT), new RegExp(`\\+${GIFT_HEAL * TEAM_GIFT} health`));
});

test('teammates know who and where you are in disguise, and nobody else does', () => {
  const match = fight([['a', 'b'], ['c', 'd']]);
  who(match, 'a').disguise = 'bush';
  match.hide('a');
  match.tick();
  const seen = (viewer: string) => match.view(viewer).players.find((p) => p.id === 'a')!;
  const id = match.view().props[0]![0];
  assert.deepEqual([seen('b').hidden, seen('b').as, seen('b').x, seen('b').disguise], [false, id, -60, null]);
  assert.deepEqual([seen('c').hidden, seen('c').as, seen('c').x, seen('c').team], [true, 0, 0, 0]);
  assert.deepEqual([seen('').hidden, seen('').x], [true, 0]);
});

test('the sounds: going down, a teammate going down, and getting up', () => {
  const match = fight([['a', 'b'], ['c', 'd']]);
  match.tick();
  const before = match.view('a');
  hit(match, 'a', 'c');
  const after = match.view('a');
  const has = (me: string) => cuesFor(before, after, me);
  assert.ok(has('a').includes('dizzy') && !has('a').includes('out'));
  assert.ok(has('b').includes('mateDown'));
  assert.ok(has('c').includes('ko'));
  assert.ok(!has('d').includes('mateDown'));
  put(match, 'b', who(match, 'a').x + 1, who(match, 'a').z);
  run(match, HELP_SECONDS - 0.1);
  let was = match.view();
  while (was.ups.length === 0) {
    const next = (match.tick(), match.view());
    if (next.ups.length > 0) for (const id of ['a', 'b']) assert.ok(cuesFor(was, next, id).includes('helpedUp'), id);
    was = next;
  }
});

test('the award for helping the most people up', () => {
  const entrant = (id: string, helped: number) => ({ id, bot: false, kills: 0, alive: true, by: '', tally: { ...newTally(), helped } });
  const awards = pickAwards([entrant('a', 1), entrant('b', 3), entrant('c', 0)], 100);
  assert.deepEqual(awards.find(([kind]) => kind === 'helper'), ['helper', 'b', 3]);
  assert.match(AWARD_LOOKS.helper.says(3), /3 teammates/);
});

test('every team has its own name and color', () => {
  assert.equal(new Set([0, 1, 2, 3].map((t) => teamLook('pairs', t).name)).size, 4);
  assert.equal(new Set([0, 1, 2, 3].map((t) => teamLook('pairs', t).color)).size, 4);
  assert.match(teamLook('bots', 1).name, /Robot/);
  assert.equal(areMates({ id: 'a', team: -1 }, { id: 'b', team: -1 }), false);
});

// --- Bots ---

/** Runs bots for these players for a while, or until `stop`. */
function play(match: Match, bots: Bot[], seconds: number, stop = () => false) {
  for (let i = 0; i < seconds * 20 && !stop(); i++) {
    for (const bot of bots) bot.think(match);
    match.tick();
  }
}

test('a bot goes and gets a teammate up when it\'s safe', () => {
  const match = fight([['a', 'x'], ['c', 'd']]);
  match.bots.add('x');
  put(match, 'a', 0, 0);
  put(match, 'x', 30, 0);
  put(match, 'c', 150, 150);
  put(match, 'd', 150, 140);
  hit(match, 'a', 'c');
  play(match, [new Bot('x', seeded(4))], DOWN_SECONDS, () => who(match, 'a').alive);
  assert.ok(who(match, 'a').alive, 'it got them up');
  assert.ok(match.now < 100);
});

test('a bot hiding right beside a teammate who goes down comes out and helps', () => {
  const match = fight([['a', 'x'], ['c', 'd']]);
  match.bots.add('x');
  put(match, 'a', 0, 0);
  put(match, 'x', 1.2, 0);
  put(match, 'c', 150, 150);
  put(match, 'd', 150, 140);
  who(match, 'x').disguise = 'bush';
  match.hide('x');
  assert.ok(who(match, 'x').hiding);
  hit(match, 'a', 'c');
  play(match, [new Bot('x', seeded(4))], 10, () => who(match, 'a').alive);
  assert.ok(who(match, 'a').alive);
});

test('a bot never shoots its teammates, even with nobody else about', () => {
  const match = fight([['a', 'x'], ['c', 'd']]);
  match.bots.add('x');
  put(match, 'a', 0, 0);
  put(match, 'x', 10, 0);
  put(match, 'c', 150, 150);
  put(match, 'd', 150, 140);
  const bot = new Bot('x', seeded(4));
  for (let i = 0; i < 40 * 20; i++) {
    match.input('a', [0, 0], [0, 0], false, 0, 0);
    bot.think(match);
    match.tick();
    assert.equal(who(match, 'x').firing, false);
  }
});

test('bots stay fairly near the person on their team', () => {
  const match = fight([['a', 'x', 'y'], ['c']]);
  for (const id of ['x', 'y']) match.bots.add(id);
  put(match, 'a', 0, 0);
  put(match, 'x', 90, 0);
  put(match, 'y', 0, -90);
  Object.assign(who(match, 'c'), { x: 200, z: 200 });
  const bots = [new Bot('x', seeded(4)), new Bot('y', seeded(9))];
  play(match, bots, 25);
  for (const id of ['x', 'y']) {
    const p = who(match, id);
    assert.ok(Math.hypot(p.x, p.z) < TEAM_FAR + 10, `${id} is ${Math.hypot(p.x, p.z)} away`);
  }
});

test('bots jump off the giant pigeon after the person on their team, and land near them', () => {
  const match = new Match(['a', 'x', 'c', 'y'], seeded(6), {}, 'limited', 'pairs', ['x', 'y']);
  for (const [id, team] of [['a', 0], ['x', 0], ['c', 1], ['y', 1]] as const) who(match, id).team = team;
  match.useMap('city', 7);
  const bots = [new Bot('x', seeded(2)), new Bot('y', seeded(3))];
  play(match, bots, 5);
  assert.ok(who(match, 'x').riding, 'it waits');
  match.jump('a');
  play(match, bots, 2);
  assert.equal(who(match, 'x').riding, false);
  assert.ok(who(match, 'y').riding, 'its own person hasn\'t jumped');
  play(match, bots, 40, () => !who(match, 'a').gliding && !who(match, 'x').gliding);
  const [a, x] = [who(match, 'a'), who(match, 'x')];
  assert.ok(Math.hypot(a.x - x.x, a.z - x.z) < 35, `${Math.hypot(a.x - x.x, a.z - x.z)} away`);
});

test('bots play whole rounds in every kind of team, and one team wins', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  let ups = 0;
  for (const [mode, robots] of [['pairs', ids], ['two', ids], ['bots', ids.slice(2)]] as [TeamMode, string[]][]) {
    const random = seeded(11);
    const match = new Match(ids, random, {}, 'limited', mode, robots);
    assert.ok(match.teamed);
    const bots = ids.map((id) => new Bot(id, random));
    for (let i = 0; i < 20 * (GAME_SECONDS + 60) && !match.finished; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      const view = match.view();
      ups += view.ups.length;
      const team = (id: string) => view.players.find((p) => p.id === id)!.team;
      for (const [by, on, damage] of view.hits) {
        if (ids.includes(by) && ids.includes(on)) assert.notEqual(team(by), team(on), `${by} did ${damage} to ${on}`);
      }
    }
    assert.ok(match.finished, mode);
    const winners = match.winnerIds();
    assert.equal(new Set(winners.map((id) => who(match, id).team)).size, 1);
    assert.deepEqual(winners, match.players.filter((p) => p.team === who(match, winners[0]!).team).map((p) => p.id));
  }
  assert.ok(ups > 0, 'somebody was helped up');
  assert.equal(MALLET, 0);
});
