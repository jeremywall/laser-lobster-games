import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUSH_COUNT, buildArena, DISGUISE_COUNT, DISGUISES_ON, groundAt, isFree, MAP_KINDS, TRASHCAN_COUNT } from '../src/arena.ts';
import type { MapKind } from '../src/arena.ts';
import { AWARD_LOOKS, newTally, pickAwards } from '../src/awards.ts';
import type { Entrant } from '../src/awards.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { bitsOf, DISGUISE_AGAIN, DISGUISE_NOTICE, DISGUISES, isDisguise, propFor } from '../src/disguise.ts';
import type { DisguiseKind } from '../src/disguise.ts';
import { hitShape, Match, shapesOfProp } from '../src/match.ts';
import { MALLET, MAX_HP, PICKUPS, SPECS, TICK_MS } from '../src/shared.ts';
import { newSlide } from '../src/slide.ts';
import { giveGuns } from './guns.ts';
import { mapOf } from './maps.ts';

const DT = TICK_MS / 1000;

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A match on a map with everything solid taken away, and no surprises, just as the fight starts. */
function fight(ids: string[], kind: MapKind = 'city', ammo: 'limited' | 'endless' = 'limited') {
  const match = new Match(ids, seeded(1), {}, ammo);
  match.useMap(kind, 7);
  for (const at of ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'chickenAt', 'zooAt', 'nightAt', 'mushroomAt', 'discoAt', 'lowGravityAt'] as const) {
    match[at] = Infinity;
  }
  const arena = match.arena!;
  arena.boxes = [];
  arena.trees = [];
  arena.hills = [];
  arena.pickups = [];
  arena.loot = [];
  arena.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  return match;
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
function put(match: Match, id: string, x: number, z: number, y = 0) {
  Object.assign(who(match, id), { x, z, y, vy: 0, gliding: false, dropping: false, past: [], lows: [], forms: [], shove: [0, 0] });
}
/** a and b 10 apart, b hiding as this, and c far off, so the fight goes on. */
function hidden(kind: DisguiseKind = 'bush', distance = 10) {
  const match = fight(['a', 'b', 'c']);
  put(match, 'a', 0, 0);
  put(match, 'b', 0, distance);
  put(match, 'c', 120, 120);
  const b = who(match, 'b');
  b.disguise = kind;
  match.hide('b');
  assert.ok(b.hiding, 'hiding');
  match.tick();
  assert.ok(b.hiding, 'still hiding');
  return { match, b };
}
function run(match: Match, seconds: number) {
  for (let t = 0; t < seconds - 1e-6; t += DT) match.tick();
}
/** What b does for one tick. */
type Doing = { move?: [number, number]; aim?: [number, number]; fire?: boolean; use?: boolean; aiming?: boolean; sprint?: boolean; crouch?: boolean };
function act(match: Match, { move = [0, 0], aim = [0, 0], fire = false, use = false, aiming = false, sprint = false, crouch = false }: Doing, id = 'b') {
  match.input(id, move, aim, fire, 0, match.madeAt, aiming, 0, sprint, crouch, use);
  match.tick();
}

test('each map has its own two disguises to find, and real ones to blend in with', () => {
  for (const kind of MAP_KINDS) {
    for (const seed of [3, 8, 21]) {
      const arena = mapOf(kind, seed);
      const found = arena.pickups.filter((p) => isDisguise(p.kind)).map((p) => p.kind);
      assert.deepEqual([...new Set(found)].sort(), [...DISGUISES_ON[kind]].sort());
      assert.equal(found.length, DISGUISE_COUNT);
      const real: Record<DisguiseKind, number> = {
        bush: arena.bushes.length, trashcan: arena.trashcans.length, gnome: arena.gnomes.length,
        crate: arena.boxes.filter((b) => b.look === 'crate').length,
        tree: arena.trees.filter((t) => t.kind === 'pine').length, palm: arena.trees.filter((t) => t.kind === 'palm').length,
      };
      for (const d of DISGUISES_ON[kind]) assert.ok(real[d] >= 30, `${real[d]} of ${d} in the ${kind}`);
      for (const o of [...arena.bushes, ...arena.trashcans]) assert.ok(isFree(arena, o.x, o.z, 0.4));
      assert.ok(arena.bushes.length <= BUSH_COUNT * 2 && arena.trashcans.length <= TRASHCAN_COUNT);
      // They come last, and aren't solid, so the same map is the same map with or without ammo boxes.
      const endless = buildArena(kind, seed, false);
      assert.deepEqual(endless.pickups, arena.pickups.filter((p) => p.kind !== 'ammo'));
    }
  }
  for (const d of DISGUISES) assert.ok(PICKUPS.includes(d));
});

test('you carry one at a time, and another swaps it', () => {
  const match = fight(['a', 'b']);
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  const weapon = a.weapon;
  match.arena!.pickups = [{ x: 0, z: 0, y: 0, kind: 'crate' }];
  match.pickupBackAt = [0];
  match.tick();
  assert.equal(a.disguise, 'crate');
  assert.ok(match.pickupBackAt[0]! > match.now, 'taken');
  assert.equal(a.weapon, weapon, 'it stays out of your hands');
  assert.equal(a.owned, 1 << MALLET);
  assert.equal(match['take'](a, 'crate'), false, 'you have that one');
  assert.equal(match['take'](a, 'trashcan'), true);
  assert.equal(a.disguise, 'trashcan');
  assert.deepEqual(match.view('a').players[0]!.disguise, [DISGUISES.indexOf('trashcan'), 0, 0]);
});

test('without one, nothing happens', () => {
  const match = fight(['a', 'b']);
  put(match, 'a', 0, 0);
  match.hide('a');
  match.hide('nobody');
  assert.equal(who(match, 'a').hiding, null);
});

test('moving, jumping, shooting, swinging, using something or getting hit ends it', () => {
  const ends = (name: string, how: (m: Match) => void) => {
    const { match, b } = hidden();
    how(match);
    assert.equal(b.hiding, null, name);
    assert.equal(b.disguise, 'bush', 'you keep it');
  };
  ends('walking', (m) => act(m, { move: [1, 0] }));
  ends('jumping', (m) => {
    m.jump('b');
    m.tick();
    assert.ok(who(m, 'b').y > 0);
  });
  ends('swinging', (m) => {
    act(m, { fire: true });
    assert.deepEqual(m.view().swings, ['b'], 'the swing still happens');
  });
  ends('shooting', (m) => {
    giveGuns([who(m, 'b')]);
    act(m, { fire: true });
    assert.ok(m.view().shots.length > 0);
  });
  ends('using something', (m) => {
    m.arena!.loot = [{ x: 1, z: 10, y: 0, yaw: 0 }];
    act(m, { use: true });
    assert.ok(who(m, 'b').using);
  });
  ends('dancing', (m) => m.dance('b', 1));
  ends('being hit', (m) => m['hurt'](who(m, 'b'), 1, 'a', 0));
  ends('being caught in a bubble', (m) => m['catchPlayer'](who(m, 'b'), { owner: 'a' } as never));
  ends('being blown away', (m) => {
    who(m, 'b').shove = [10, 0];
    m.tick();
  });
  ends('being washed away', (m) => {
    who(m, 'b').washed = 1;
    m.tick();
  });
  ends('being slimed by a ghost', (m) => {
    Object.assign(who(m, 'c'), { alive: false, ghost: true, x: 0, y: 0.5, z: 10, slimeAt: 0 });
    m.tick();
    assert.equal(m.view().slimes.length, 1);
  });
});

test('looking about, aiming, reloading and swapping weapons do not end it, and the thing never turns', () => {
  const { match, b } = hidden('gnome');
  giveGuns([b]);
  b.ammo[b.weapon] = [1, 60];
  const was = match.view().props;
  act(match, { aim: [2, 0.5] });
  act(match, { aim: [-1, -0.5], aiming: true });
  act(match, { sprint: true, crouch: true });
  // Holding Use with nothing about isn't using anything, and a worn stick may drift.
  act(match, { use: true, move: [0.1, 0.05] });
  match.reload('b');
  run(match, 3);
  assert.ok(b.ammo[b.weapon]![0] > 1, 'reloaded');
  match.pickWeapon('b', MALLET);
  run(match, 2);
  assert.ok(b.hiding);
  assert.deepEqual([b.x, b.z], [0, 10]);
  assert.deepEqual(match.view().props, was);
});

test('it is ready again 3 s after it ends, for the whole round', () => {
  assert.equal(DISGUISE_AGAIN, 3);
  const { match, b } = hidden();
  for (let round = 0; round < 3; round++) {
    act(match, { move: [1, 0] });
    match.input('b', [0, 0], [0, 0], false, 0, match.madeAt);
    match.tick();
    match.hide('b');
    assert.equal(b.hiding, null, 'too soon');
    run(match, DISGUISE_AGAIN - 0.2);
    match.hide('b');
    assert.equal(b.hiding, null, 'still too soon');
    const [, , left] = match.view('b').players[1]!.disguise!;
    assert.ok(left > 0 && left < 0.25, `${left}`);
    run(match, 0.2);
    match.hide('b');
    assert.ok(b.hiding, 'ready');
    match.tick();
  }
});

test('not in the air, in a bubble, sliding, washed along, knocked about, on the pigeon or as a ghost', () => {
  const cannot = (name: string, how: (m: Match) => void) => {
    const match = fight(['a', 'b', 'c']);
    put(match, 'b', 0, 0);
    who(match, 'b').disguise = 'bush';
    how(match);
    match.hide('b');
    assert.equal(who(match, 'b').hiding, null, name);
  };
  cannot('in the air', (m) => { who(m, 'b').y = 2; });
  cannot('under a parachute', (m) => { who(m, 'b').gliding = true; });
  cannot('on the pigeon', (m) => { who(m, 'b').riding = true; });
  cannot('in a bubble', (m) => { who(m, 'b').caught = { by: 'a', at: m.now, from: 0, lasts: 3 }; });
  cannot('falling out of one', (m) => { who(m, 'b').falling = { by: 'a', from: 3 }; });
  cannot('sliding', (m) => { who(m, 'b').slide = { ...newSlide(), on: true }; });
  cannot('washed along', (m) => { who(m, 'b').washed = 1; });
  cannot('sent flying', (m) => { who(m, 'b').shove = [5, 0]; });
  cannot('as a ghost', (m) => Object.assign(who(m, 'b'), { alive: false, ghost: true }));
  cannot('once the fight is over', (m) => { m.phase = 'done'; });
  // But up on something is fine.
  const match = fight(['a', 'b']);
  match.arena!.boxes = [{ x0: -3, x1: 3, z0: -3, z1: 3, h: 4, look: 'building', tint: 0 }];
  put(match, 'b', 0, 0, 4);
  who(match, 'b').disguise = 'trashcan';
  match.hide('b');
  assert.equal(who(match, 'b').hiding?.y, 4);
  match.tick();
  assert.ok(who(match, 'b').hiding);
});

test('others are told nothing about who is hiding, or where', () => {
  const { match, b } = hidden('trashcan');
  giveGuns([b]);
  Object.assign(b, { shield: 30, kills: 1, slimeSafe: match.now + 5, rushUntil: match.now + 5, size: 1, sizeUntil: match.now + 0.1, yaw: 1, pitch: 0.4 });
  match.reload('b');
  const id = b.hiding!.id;
  for (let i = 0; i < 4; i++) {
    match.tick();
    for (const viewer of ['a', 'c', '']) {
      const state = match.view(viewer);
      const seen = state.players.find((p) => p.id === 'b')!;
      const { id: name, alive, hidden: isHidden, kills, disguise, caught, using, ammo, by, team, helper, driving, passenger, ...rest } = seen;
      assert.deepEqual([name, alive, isHidden, kills, disguise, caught, using, ammo, by, team, helper, driving, passenger], ['b', true, true, 1, null, null, null, [], '', -1, '', -1, -1]);
      for (const [key, value] of Object.entries(rest)) assert.ok(value === 0 || value === false, `${key} is ${value}`);
      assert.ok(!state.shrunk.includes('b'));
      // The thing itself is there to draw, and that's all.
      assert.deepEqual(state.props.map((p) => p.slice(0, 5)), [[id, DISGUISES.indexOf('trashcan'), 0, 0, 10]]);
      assert.ok(!JSON.stringify({ ...state, players: [] }).includes('"b"'));
    }
    const mine = match.view('b').players.find((p) => p.id === 'b')!;
    assert.deepEqual([mine.x, mine.z, mine.hidden, mine.disguise![1]], [0, 10, false, id]);
  }
  // Nor does anyone hear what anyone else is carrying.
  match['unhide'](b);
  assert.equal(match.view('a').players.find((p) => p.id === 'b')!.disguise, null);
});

test('the order of the things in the list does not say whose they are', () => {
  const match = fight(['a', 'b', 'c']);
  put(match, 'a', 0, 0);
  put(match, 'b', 20, 0);
  put(match, 'c', 40, 0);
  for (const id of ['c', 'a', 'b']) {
    who(match, id).disguise = 'bush';
    match.hide(id);
  }
  assert.deepEqual(match.view().props.map((p) => p[2]), [40, 0, 20]);
});

test('what shots can hit matches what is drawn', () => {
  const high = (kind: DisguiseKind) => Math.max(...bitsOf(kind).map((b) => b.up + b.height));
  assert.ok(high('gnome') < 1 && high('bush') < 1.3 && high('trashcan') < 1.3 && high('crate') === 1.5);
  assert.ok(high('tree') > 8 && high('palm') > 6);

  const shoot = (kind: DisguiseKind, x: number, y: number) => {
    const { match, b } = hidden(kind);
    const a = who(match, 'a');
    giveGuns([a], 'sniper');
    a.x = x;
    a.nextShot = 0;
    act(match, { fire: true, aim: [0, Math.atan2(y - 1.55, 10)] }, 'a');
    return b.hp < MAX_HP;
  };
  assert.ok(shoot('gnome', 0, 0.5) && !shoot('gnome', 0, 1.4), 'over a gnome');
  assert.ok(shoot('crate', 0.72, 0.8) && !shoot('crate', 0.85, 0.8) && !shoot('crate', 0, 1.9));
  assert.ok(shoot('trashcan', 0.3, 0.8) && !shoot('trashcan', 0.6, 0.8));
  assert.ok(shoot('bush', 0.7, 0.6) && !shoot('bush', 1.1, 0.6));
  assert.ok(shoot('tree', 0, 1.5) && !shoot('tree', 1.2, 1.5), 'beside the trunk');
  assert.ok(shoot('tree', 1.2, 3.2) && shoot('tree', 0, 7.5), 'the branches, and near the top');
  assert.ok(shoot('palm', 1.5, 6.3) && !shoot('palm', 1.5, 3));

  // A crate's corners count, from any side.
  const [crate] = shapesOfProp({ kind: 'crate', x: 0, y: 0, z: 0 });
  const d = Math.SQRT1_2;
  assert.ok(Math.abs(hitShape([-5, 1, -5], [d, 0, d], crate!)! - (Math.hypot(5, 5) - Math.hypot(0.75, 0.75))) < 1e-6);
  assert.equal(hitShape([-5, 1, 0.8], [1, 0, 0], crate!), null);
});

test('a whole shotgun blast lands, a rocket in the branches counts, and so does a mallet', () => {
  {
    const { match, b } = hidden('tree', 4);
    giveGuns([who(match, 'a')], 'shotgun');
    act(match, { fire: true, aim: [0, 0.75] }, 'a');
    assert.equal(b.hiding, null);
    assert.ok(MAX_HP - b.hp > SPECS.shotgun.damage * 4, `${MAX_HP - b.hp}`);
  }
  {
    const { match, b } = hidden('tree');
    giveGuns([who(match, 'a')], 'rpg');
    act(match, { fire: true, aim: [0, Math.atan2(6.5, 10)] }, 'a');
    run(match, 1);
    assert.ok(b.hp < MAX_HP && !b.hiding);
  }
  {
    const { match, b } = hidden('gnome', 1.8);
    act(match, { fire: true, aim: [0, -0.4] }, 'a');
    assert.ok(b.hp < MAX_HP && !b.hiding);
    assert.equal(match.view().bonks.length, 1);
  }
  {
    const { match, b } = hidden('crate', 6);
    giveGuns([who(match, 'a')], 'bubble');
    act(match, { fire: true, aim: [0, -0.1] }, 'a');
    run(match, 0.6);
    assert.ok(b.caught && !b.hiding);
    assert.equal(b.caught.by, 'a');
  }
});

test('a shot is checked against what the shooter saw', () => {
  const { match, b } = hidden('tree');
  const a = who(match, 'a');
  giveGuns([a], 'sniper');
  run(match, 0.5);
  // b comes out, and a, whose screen is 200 ms behind, shoots the top of the tree it still sees.
  match.madeAt = 10000;
  act(match, { move: [0.3, 0] });
  match.input('a', [0, 0], [0, Math.atan2(5, 10)], true, 0, match.madeAt - 200);
  match.tick();
  assert.ok(b.hp < MAX_HP);
});

test('the zone still hurts, and does not give you away until it knocks you out', () => {
  const { match, b } = hidden();
  match.zoneEnd = { x: 0, z: 0 };
  Object.assign(b, { hp: 5 });
  match.playTime = 320;
  match.tick();
  const hp = b.hp;
  assert.ok(hp < 5 && b.hiding);
  assert.deepEqual(match.view('a').hits, []);
  while (b.alive) match.tick();
  assert.equal(b.hiding, null);
  assert.equal(b.disguise, null, 'and that was that');
  const state = match.view('a');
  assert.equal(state.props.length, 0);
  assert.equal(state.outs.length, 1);
});

test('a bush picks nothing up, and everyone comes out at the end', () => {
  const { match, b } = hidden();
  b.hp = 50;
  match.arena!.pickups = [{ x: 0, z: 10, y: 0, kind: 'health' }];
  match.pickupBackAt = [0];
  match.tick();
  assert.equal(b.hp, 50);
  act(match, { move: [0.5, 0] });
  assert.ok(b.hp > 50);
  const other = hidden();
  other.match['hurt'](who(other.match, 'a'), 999, 'c', 0);
  other.match['hurt'](who(other.match, 'c'), 999, '', -1);
  other.match.tick();
  assert.equal(other.match.phase, 'done');
  assert.equal(other.b.hiding, null);
  assert.equal(other.match.view().players.find((p) => p.id === 'b')!.hidden, false);
});

test('there is a puff as you change and as you come out, heard only close by', () => {
  const match = fight(['a', 'b', 'c']);
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 10);
  put(match, 'c', 120, 120);
  const start = match.view('a');
  who(match, 'b').disguise = 'crate';
  match.hide('b');
  match.tick();
  const into = match.view('a');
  assert.deepEqual(into.changes, [[into.props[0]![0], 0, 0, 10, 1]]);
  assert.ok(cuesFor(start, into, 'a').includes('disguise'));
  assert.ok(!cuesFor(start, into, 'c').includes('disguise'));
  assert.ok(cuesFor(match.view('b'), match.view('b'), 'b').includes('disguise'), 'and by you');
  match.tick();
  assert.deepEqual(match.view().changes, []);
  act(match, { move: [1, 0] });
  const back = match.view('a');
  assert.equal(back.changes[0]![4], 0);
  assert.ok(cuesFor(into, back, 'a').includes('undisguise'));
  // Finding one is a sound of its own, just for you.
  const before = match.view('c');
  match['take'](who(match, 'c'), 'crate');
  assert.ok(cuesFor(before, match.view('c'), 'c').includes('costume'));
  assert.ok(!cuesFor(match.view('a'), match.view('a'), 'a').includes('costume'));
});

test('it stands on a slope like the real ones, and square to the map if it is a crate', () => {
  const arena = mapOf('forest', 5);
  const hill = arena.hills[0]!;
  const at = { x: hill.x + hill.r * 0.5, z: hill.z, y: 0, yaw: 1.2 };
  const y = at.y = groundAt(arena, at.x, at.z);
  const gnome = propFor(arena, 1, 'gnome', at);
  assert.ok(gnome.y <= y && gnome.y > y - 0.1 && gnome.up![1] < 1, 'it leans');
  const tree = propFor(arena, 1, 'tree', at);
  assert.ok(tree.y <= y && tree.y > y - 0.5);
  assert.equal(propFor(arena, 1, 'crate', at).yaw, 0);
  assert.equal(propFor(arena, 1, 'gnome', at).yaw, 1.2);
});

test('aliens and the rest walk past too, unless they are right next to it', () => {
  const { match, b } = hidden();
  const names = (at: { x: number; z: number }) => match['noticedFrom'](at).map((p) => p.id);
  assert.deepEqual(names({ x: 0, z: 10 - DISGUISE_NOTICE - 1 }), ['a', 'c']);
  assert.deepEqual(names({ x: 0, z: 10 - DISGUISE_NOTICE + 1 }), ['a', 'b', 'c']);
  match['unhide'](b);
  assert.deepEqual(names({ x: 0, z: 0 }), ['a', 'b', 'c']);
});

test('there is an award for the longest time in disguise', () => {
  const { match, b } = hidden();
  run(match, 6);
  assert.ok(Math.abs(b.tally.hidden - 6) < 0.2, `${b.tally.hidden}`);
  const entrant = (id: string, seconds: number): Entrant => ({ id, bot: false, kills: 0, alive: true, by: '', tally: { ...newTally(), hidden: seconds, shots: 99, lasted: 100 } });
  assert.deepEqual(pickAwards([entrant('a', 12.3), entrant('b', 31.8), entrant('c', 2)], 100), [['disguise', 'b', 32]]);
  assert.deepEqual(pickAwards([entrant('a', 2), entrant('b', 0)], 100), []);
  assert.match(AWARD_LOOKS.disguise.says(32), /32 s/);
});

// --- Bots ---

/** A bot at (0, 0) facing `yaw`, and b 20 units ahead who hides once it has looked around. */
function watcher(yaw: number, distance = 20, seen = false) {
  const match = fight(['bot', 'b', 'c'], 'city', 'endless');
  put(match, 'bot', 0, 0);
  put(match, 'b', 0, distance);
  put(match, 'c', 150, 150);
  const me = who(match, 'bot');
  giveGuns([me]);
  me.yaw = yaw;
  const bot = new Bot('bot', seeded(4));
  Object.assign(bot, { play: 60 });
  if (seen) bot.think(match);
  who(match, 'b').disguise = 'bush';
  match.hide('b');
  me.yaw = yaw;
  bot.think(match);
  return { match, me, bot, target: () => bot['target'] as { id?: string } | null };
}

test('bots walk past someone in disguise unless they saw them change or come close', () => {
  assert.equal(watcher(Math.PI).target(), null, 'behind its back');
  assert.equal(watcher(0).target()?.id, 'b', 'right in front of it');
  assert.equal(watcher(Math.PI, 20, true).target()?.id, 'b', 'it was already after them');
  assert.equal(watcher(Math.PI, DISGUISE_NOTICE - 1).target()?.id, 'b', 'next to them');

  // Once it knows, it knows until they come out, and then it can be fooled again.
  const { match, me, bot, target } = watcher(Math.PI);
  const look = () => {
    Object.assign(bot, { nextThought: 0 });
    bot.think(match);
  };
  look();
  assert.equal(target(), null);
  put(match, 'bot', 0, 16);
  look();
  assert.equal(target()?.id, 'b');
  put(match, 'bot', 0, -10);
  look();
  assert.equal(target()?.id, 'b');
  match['unhide'](who(match, 'b'));
  who(match, 'b').disguiseAt = 0;
  put(match, 'bot', 0, -60);
  put(match, 'b', 0, 40);
  look();
  me.yaw = Math.PI;
  match.hide('b');
  look();
  assert.equal(target(), null);
});

test('a bot shoots at the middle of what it knows is someone, however short', () => {
  const { match, me, bot } = watcher(0, 12);
  match['unhide'](who(match, 'b'));
  Object.assign(who(match, 'b'), { disguise: 'gnome', disguiseAt: 0 });
  match.hide('b');
  Object.assign(bot, { nextThought: 0, seenSince: -100 });
  me.yaw = 0;
  let hits = 0;
  for (let i = 0; i < 20 * 15; i++) {
    bot.think(match);
    match.tick();
    hits += match.view().hits.length;
  }
  assert.ok(hits > 0);
});

test('bots hide now and then, keep still, and come out for someone close, the zone, or boredom', () => {
  const alone = (seed: number, hp = MAX_HP) => {
    const match = fight(['bot', 'b', 'c'], 'city', 'endless');
    put(match, 'bot', 0, 0);
    put(match, 'b', 150, -150);
    put(match, 'c', 150, 150);
    const me = who(match, 'bot');
    giveGuns([me]);
    me.disguise = 'crate';
    me.hp = hp;
    const bot = new Bot('bot', seeded(seed));
    Object.assign(bot, { play: 60 });
    return { match, me, bot };
  };
  let hid = 0;
  let longest = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { match, me, bot } = alone(seed);
    let from: { x: number; z: number; at: number } | null = null;
    for (let i = 0; i < 20 * 45; i++) {
      bot.think(match);
      match.tick();
      if (me.hiding && !from) {
        hid++;
        from = { x: me.x, z: me.z, at: match.now };
      }
      if (me.hiding && from) {
        assert.ok(Math.hypot(me.x - from.x, me.z - from.z) < 0.1);
        longest = Math.max(longest, match.now - from.at);
      }
      if (!me.hiding) from = null;
    }
  }
  assert.ok(hid >= 4 && hid < 12 * 6, `hid ${hid} times`);
  assert.ok(longest > 7 && longest < 21, `${longest}`);

  // Badly hurt with nobody about, it's quick to.
  const { match, me, bot } = alone(3, 20);
  for (let i = 0; i < 20 * 20 && !me.hiding; i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(me.hiding);
  // Someone walking up to it gets a surprise.
  put(match, 'b', me.x, me.z + 30);
  for (let i = 0; i < 10; i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(me.hiding, 'it lets them come');
  put(match, 'b', me.x, me.z + 5);
  for (let i = 0; i < 60 && me.hiding; i++) {
    bot.think(match);
    match.tick();
  }
  assert.equal(me.hiding, null);
});

test('bots pick up a disguise if they have none', () => {
  const match = fight(['bot', 'b', 'c']);
  put(match, 'bot', 0, 0);
  put(match, 'b', 150, -150);
  put(match, 'c', 150, 150);
  giveGuns([who(match, 'bot')]);
  match.arena!.pickups = [{ x: 0, z: 25, y: 0, kind: 'trashcan' }];
  match.pickupBackAt = [0];
  const bot = new Bot('bot', seeded(4));
  for (let i = 0; i < 20 * 8; i++) {
    bot.think(match);
    match.tick();
  }
  assert.equal(who(match, 'bot').disguise, 'trashcan');
  assert.equal(bot['lootNear'](Object.assign(match, { pickupBackAt: [0] }), who(match, 'bot')), null, 'one is enough');
});

test('whole games with bots play to the end, with some of them hiding', () => {
  let changes = 0;
  for (const [i, map] of (['city', 'island', 'suburbs', 'forest'] as const).entries()) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const random = seeded(i + 21);
    const match = new Match(ids, random, { map });
    const bots = ids.map((id) => new Bot(id, random));
    for (let t = 0; t < 20 * 420 && !match.finished; t++) {
      for (const b of bots) b.think(match);
      match.tick();
      const state = match.view('a');
      changes += state.changes.length;
      assert.equal(state.props.length, match.players.filter((p) => p.hiding).length);
      for (const p of match.players) assert.ok(!p.hiding || (p.alive && p.disguise === p.hiding.kind));
    }
    assert.ok(match.finished);
    assert.equal(match.view().props.length, 0);
  }
  assert.ok(changes > 0);
});
