import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { cuesFor, loopsFor } from '../src/cues.ts';
import {
  BURN_TIME, CHOP_TIME, COOK_TIME, FIRE_TIME, Match, PENALTY, RETURN_TIME, SHIFT, SPRAY_TIME, WASH_TIME,
} from '../src/match.ts';
import { facingTile, KITCHEN_IDS, kitchen, KITCHENS, plateTakes, RADIUS, RECIPES } from '../src/shared.ts';
import type { Item, KitchenId, State } from '../src/shared.ts';

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

function run(match: Match, seconds: number, each?: () => void) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    each?.();
    match.tick();
  }
}

const RIGHT = 0;
const DOWN = 1;
const LEFT = 2;
const UP = 3;

/** A shift that's started, with no tickets yet, in the Corner Diner unless said. */
function shift(ids: string[] = ['a'], kitchenId: KitchenId = 'corner') {
  const match = new Match(ids, kitchenId, seeded(1));
  while (match.phase !== 'shift') match.tick();
  match.tickets = [];
  match.nextTicket = Infinity;
  return match;
}

/** Stands a cook in the middle of a floor tile, facing a way. */
function stand(match: Match, id: string, col: number, row: number, facing: number) {
  const c = match.find(id)!;
  c.x = col + 0.5;
  c.y = row + 0.5;
  c.facing = facing;
  return c;
}

/** Keeps holding Use, the way a browser repeats itself. */
const holdUse = (match: Match, id: string) => () => match.steer(id, 0, 0, true);

// Corner Diner spots (see KITCHENS.corner): crates along the top, boards and grills on the left.
const BUN = [1, 1, UP] as const;
const PATTY = [3, 1, UP] as const;
const POTATO = [7, 1, UP] as const;
const ICECREAM = [9, 1, UP] as const;
const BOARD = [1, 2, LEFT] as const;
const GRILL = [1, 5, LEFT] as const;
const FRYER = [1, 7, DOWN] as const;
const BLENDER = [5, 7, DOWN] as const;
const EXTINGUISHER = [7, 7, DOWN] as const;
const WINDOW = [11, 1, RIGHT] as const;
const HATCH = [11, 2, RIGHT] as const;
const RACK = [11, 4, RIGHT] as const;
const SINK = [11, 5, RIGHT] as const;
const TRASH = [11, 7, RIGHT] as const;
const COUNTER = [3, 3, RIGHT] as const;

function grabAt(match: Match, id: string, spot: readonly [number, number, number]) {
  stand(match, id, ...spot);
  match.grab(id);
  return match.find(id)!.held;
}

const counterTile = (match: Match) => match.tile(4, 3);

test('every kitchen is the same width all the way down, with everything its menu needs', () => {
  for (const id of KITCHEN_IDS) {
    const k = kitchen(id);
    for (const row of k.rows) assert.equal(row.length, k.cols, `${id}: ${row}`);
    for (const kind of ['window', 'rack', 'dirty', 'sink', 'trash'] as const) assert.ok(k.kinds.includes(kind), `${id} has a ${kind}`);
    assert.ok(k.extinguisher >= 0, `${id} has an extinguisher`);
    for (const r of k.menu) {
      for (const f of RECIPES[r].parts) assert.ok(k.crates.includes(f), `${id} has a crate of ${f}`);
    }
    for (const [col, row] of k.spawns) assert.equal(k.rows[row]![col], '.', `${id} spawn on the floor`);
    // Every crate and station can be reached from every spawn.
    const match = new Match(['a'], id);
    for (let t = 0; t < k.kinds.length; t++) {
      if (k.kinds[t] === 'floor' || k.rows.join('')[t] === '#') continue;
      const col = t % k.cols;
      const row = Math.floor(t / k.cols);
      const reachable = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => k.rows[row + dy!]?.[col + dx!] === '.');
      assert.ok(reachable, `${id}: ${k.kinds[t]} at ${col},${row} can be reached`);
    }
    assert.equal(match.counts[k.kinds.indexOf('rack')], KITCHENS[id].plates);
  }
});

test('the kitchen opens after a countdown, runs a three-minute shift, then shows the stars', () => {
  const match = new Match(['a', 'b']);
  assert.equal(match.phase, 'ready');
  run(match, 3);
  assert.equal(match.phase, 'shift');
  assert.equal(match.view().clock, SHIFT);
  // The first ticket comes at once, and it's an easy one.
  assert.equal(match.tickets.length, 1);
  assert.equal(match.tickets[0]!.recipe, 'burger');
  run(match, SHIFT);
  assert.equal(match.phase, 'done');
  run(match, 8);
  assert.ok(match.finished);
});

test('cooks walk on the floor and counters stop them', () => {
  const match = shift();
  stand(match, 'a', 1, 1, DOWN);
  run(match, 1, () => match.steer('a', -1, 0));
  // The cutting board column is counter: stopped at the edge of the floor.
  assert.ok(Math.abs(match.find('a')!.x - (1 + RADIUS)) < 0.01);
  assert.equal(match.find('a')!.facing, LEFT);
  run(match, 1, () => match.steer('a', 0, -1));
  assert.ok(Math.abs(match.find('a')!.y - (1 + RADIUS)) < 0.01);
  assert.equal(match.find('a')!.facing, UP);
  run(match, 2, () => match.steer('a', 1, 0));
  assert.ok(match.find('a')!.x > 5, 'walks right along the row');
});

test('nobody moves or grabs before the kitchen opens', () => {
  const match = new Match(['a']);
  const start = { ...match.find('a')! };
  run(match, 2, () => match.steer('a', 1, 0));
  assert.equal(match.find('a')!.x, start.x);
  stand(match, 'a', ...BUN);
  match.grab('a');
  assert.equal(match.find('a')!.held, null);
});

test('crates hand out raw food, and food goes down on a counter and back up', () => {
  const match = shift();
  assert.deepEqual(grabAt(match, 'a', BUN), { k: 'food', f: 'bun', s: 'raw', p: 0 });
  // Can't put things back in a crate.
  match.grab('a');
  assert.ok(match.find('a')!.held);
  grabAt(match, 'a', COUNTER);
  assert.equal(match.find('a')!.held, null);
  assert.equal(match.items[counterTile(match)]?.k, 'food');
  grabAt(match, 'a', COUNTER);
  assert.equal(match.find('a')!.held?.k, 'food');
});

test('holding Use at a cutting board chops, and only there', () => {
  const match = shift();
  // Corner has no lettuce, so chop a potato.
  grabAt(match, 'a', POTATO);
  grabAt(match, 'a', BOARD);
  const board = match.tile(0, 2);
  assert.equal(match.items[board]?.k, 'food');
  run(match, CHOP_TIME / 2);
  assert.equal((match.items[board] as Item & { k: 'food' }).p, 0, 'no chopping without Use');
  run(match, CHOP_TIME / 2, holdUse(match, 'a'));
  assert.equal((match.items[board] as Item & { k: 'food' }).s, 'raw');
  // The rest of the way.
  run(match, CHOP_TIME / 2 + 0.05, holdUse(match, 'a'));
  assert.equal((match.items[board] as Item & { k: 'food' }).s, 'chopped');
});

test('cookers only take their own food, and only once it is chopped if it needs chopping', () => {
  const match = shift();
  grabAt(match, 'a', POTATO);
  grabAt(match, 'a', FRYER);
  assert.equal(match.find('a')!.held?.k, 'food', 'a raw potato needs chopping first');
  grabAt(match, 'a', GRILL);
  assert.equal(match.find('a')!.held?.k, 'food', 'potatoes don’t go on the grill');
  match.find('a')!.held = { k: 'food', f: 'potato', s: 'chopped', p: 0 };
  grabAt(match, 'a', FRYER);
  assert.equal(match.find('a')!.held, null);
  grabAt(match, 'a', ICECREAM);
  grabAt(match, 'a', GRILL);
  assert.equal(match.find('a')!.held?.k, 'food', 'ice cream goes in the blender');
  grabAt(match, 'a', BLENDER);
  assert.equal(match.find('a')!.held, null);
});

test('food on the grill cooks, burns, then catches fire; the extinguisher puts it out', () => {
  const match = shift();
  grabAt(match, 'a', PATTY);
  grabAt(match, 'a', GRILL);
  const grill = match.tile(0, 5);
  const patty = () => match.items[grill] as (Item & { k: 'food' }) | null;
  run(match, COOK_TIME.grill + 0.05);
  assert.equal(patty()?.s, 'cooked');
  run(match, BURN_TIME);
  assert.equal(patty()?.s, 'burnt');
  run(match, FIRE_TIME);
  assert.equal(patty(), null);
  assert.equal(match.fire[grill], 1);
  // Nothing can be put on or taken off a fire, and Use without the extinguisher does nothing.
  grabAt(match, 'a', PATTY);
  grabAt(match, 'a', GRILL);
  assert.equal(match.find('a')!.held?.k, 'food');
  run(match, 1, holdUse(match, 'a'));
  assert.equal(match.fire[grill], 1);
  match.find('a')!.held = null;
  assert.equal(grabAt(match, 'a', EXTINGUISHER)?.k, 'ext');
  stand(match, 'a', ...GRILL);
  run(match, SPRAY_TIME + 0.05, holdUse(match, 'a'));
  assert.equal(match.fire[grill], 0);
});

test('burnt food goes in the trash; the trash empties a plate but keeps it', () => {
  const match = shift();
  match.find('a')!.held = { k: 'food', f: 'patty', s: 'burnt', p: 0 };
  grabAt(match, 'a', TRASH);
  assert.equal(match.find('a')!.held, null);
  match.find('a')!.held = { k: 'plate', parts: ['bun', 'patty'] };
  grabAt(match, 'a', TRASH);
  assert.deepEqual(match.find('a')!.held, { k: 'plate', parts: [] });
});

test('plates take ready food on the way to a dish on the menu, and nothing else', () => {
  const menu = kitchen('corner').menu;
  const food = (f: Item & { k: 'food' }) => f;
  assert.ok(plateTakes([], food({ k: 'food', f: 'bun', s: 'raw', p: 0 }), menu));
  assert.ok(plateTakes(['bun'], food({ k: 'food', f: 'patty', s: 'cooked', p: 0 }), menu));
  assert.ok(!plateTakes(['bun'], food({ k: 'food', f: 'patty', s: 'raw', p: 0 }), menu), 'raw patty');
  assert.ok(!plateTakes(['bun'], food({ k: 'food', f: 'patty', s: 'burnt', p: 0 }), menu), 'burnt patty');
  assert.ok(!plateTakes(['bun'], food({ k: 'food', f: 'bun', s: 'raw', p: 0 }), menu), 'two buns');
  assert.ok(!plateTakes(['bun', 'patty'], food({ k: 'food', f: 'sausage', s: 'cooked', p: 0 }), menu), 'no such dish');
  assert.ok(!plateTakes(['bun', 'patty'], food({ k: 'food', f: 'cheese', s: 'raw', p: 0 }), menu), 'no cheeseburgers in the Corner Diner');
  assert.ok(plateTakes(['bun', 'patty'], food({ k: 'food', f: 'cheese', s: 'raw', p: 0 }), kitchen('split').menu));
  assert.ok(!plateTakes([], food({ k: 'food', f: 'icecream', s: 'cooked', p: 0 }), menu), 'shakes are their own glass');
});

test('a burger is made on a plate and served for its price and a tip; the plate comes back dirty', () => {
  const match = shift();
  match.addTicket('burger');
  // A plate on the counter, a bun on it, then a cooked patty from the grill onto it.
  assert.deepEqual(grabAt(match, 'a', RACK), { k: 'plate', parts: [], dirty: undefined });
  grabAt(match, 'a', COUNTER);
  grabAt(match, 'a', BUN);
  grabAt(match, 'a', COUNTER);
  assert.deepEqual((match.items[counterTile(match)] as Item & { k: 'plate' }).parts, ['bun']);
  grabAt(match, 'a', PATTY);
  grabAt(match, 'a', GRILL);
  run(match, COOK_TIME.grill + 0.05);
  grabAt(match, 'a', COUNTER); // Pick up the plate...
  grabAt(match, 'a', GRILL); // ...and scoop the patty onto it.
  assert.deepEqual(match.find('a')!.held, { k: 'plate', parts: ['bun', 'patty'], dirty: undefined });
  const left = match.tickets[0]!.left;
  grabAt(match, 'a', WINDOW);
  assert.equal(match.find('a')!.held, null);
  assert.equal(match.served, 1);
  assert.equal(match.tickets.length, 0);
  const tip = Math.round(RECIPES.burger.price * 0.5 * (left / match.kitchen.patience));
  assert.equal(match.money, RECIPES.burger.price + tip);
  assert.ok(tip > 0);
  // Back through the hatch, dirty.
  const hatch = match.tile(12, 2);
  run(match, RETURN_TIME - 0.5);
  assert.equal(match.counts[hatch], 0);
  run(match, 0.6);
  assert.equal(match.counts[hatch], 1);
});

test('the window refuses food no ticket wants', () => {
  const match = shift();
  match.addTicket('hotdog');
  match.find('a')!.held = { k: 'plate', parts: ['bun', 'patty'] };
  grabAt(match, 'a', WINDOW);
  assert.equal(match.served, 0);
  assert.equal(match.find('a')!.held?.k, 'plate');
  match.find('a')!.held = { k: 'plate', parts: ['bun'] };
  grabAt(match, 'a', WINDOW);
  assert.equal(match.served, 0);
});

test('a milkshake is blended and served in its own glass', () => {
  const match = shift();
  match.addTicket('shake');
  grabAt(match, 'a', ICECREAM);
  grabAt(match, 'a', BLENDER);
  run(match, COOK_TIME.blender + 0.05);
  // A milkshake never burns.
  run(match, BURN_TIME + FIRE_TIME + 1);
  assert.deepEqual(grabAt(match, 'a', BLENDER), { k: 'food', f: 'icecream', s: 'cooked', p: 0 });
  grabAt(match, 'a', WINDOW);
  assert.equal(match.served, 1);
  assert.equal(match.returns.length, 0, 'no plate to come back');
});

test('a ticket that runs out costs money, but the total never goes below zero', () => {
  const match = shift();
  match.money = 6;
  match.addTicket('fries');
  run(match, match.kitchen.patience + 0.1);
  assert.equal(match.missed, 1);
  assert.equal(match.money, 6 - PENALTY);
  match.addTicket('fries').left = 1;
  run(match, 1.1);
  assert.equal(match.missed, 2);
  assert.equal(match.money, 0);
});

test('dirty plates go in the sink, and holding Use washes them back onto the rack', () => {
  const match = shift();
  const rack = match.tile(12, 4);
  const sink = match.tile(12, 5);
  const plates = match.counts[rack]!;
  match.counts[match.tile(12, 2)] = 1;
  assert.deepEqual(grabAt(match, 'a', HATCH), { k: 'plate', parts: [], dirty: true });
  // Dirty plates can't go on the clean rack.
  grabAt(match, 'a', RACK);
  assert.equal(match.find('a')!.held?.k, 'plate');
  grabAt(match, 'a', SINK);
  assert.equal(match.counts[sink], 1);
  run(match, WASH_TIME + 0.05, holdUse(match, 'a'));
  assert.equal(match.counts[sink], 0);
  assert.equal(match.counts[rack], plates + 1);
});

test('tickets come faster for more cooks, and the star goals grow to match', () => {
  const count = (n: number) => {
    const match = new Match(Array.from({ length: n }, (_, i) => `p${i}`), 'corner', seeded(3));
    run(match, 3 + 40);
    return { tickets: match.tickets.length + match.missed, goals: match.goals };
  };
  const one = count(1);
  const four = count(4);
  assert.ok(four.tickets > one.tickets, `${four.tickets} vs ${one.tickets}`);
  assert.ok(four.goals[2] > one.goals[2]);
  assert.ok(one.goals[0] < one.goals[1] && one.goals[1] < one.goals[2]);
});

test('no more than five tickets wait at once', () => {
  const match = shift(['a', 'b', 'c', 'd']);
  run(match, 60);
  assert.ok(match.tickets.length <= 5);
});

test('stars: everyone wins together with a star, and nobody without', () => {
  const match = shift(['a', 'b']);
  assert.equal(match.stars(), 0);
  assert.deepEqual(match.winnerIds(), []);
  match.money = match.goals[0];
  assert.equal(match.stars(), 1);
  assert.deepEqual(match.winnerIds(), ['a', 'b']);
  match.money = match.goals[2] + 50;
  assert.equal(match.stars(), 3);
});

test('a cook who leaves puts their plate or extinguisher back', () => {
  const match = shift(['a', 'b']);
  const rack = match.tile(12, 4);
  const plates = match.counts[rack]!;
  grabAt(match, 'a', RACK);
  match.leave('a');
  assert.equal(match.counts[rack], plates);
  grabAt(match, 'b', EXTINGUISHER);
  match.leave('b');
  assert.equal(match.items[match.kitchen.extinguisher]?.k, 'ext');
  assert.equal(match.cooks.length, 0);
});

test('a cook faces the tile next to theirs, the way they last moved', () => {
  const k = kitchen('corner');
  assert.equal(facingTile(k, 1.5, 1.5, UP), k.cols * 0 + 1);
  assert.equal(facingTile(k, 1.5, 1.5, LEFT), k.cols * 1 + 0);
  assert.equal(facingTile(k, 0.5, 0.5, UP), null);
  const match = shift();
  stand(match, 'a', 5, 4, RIGHT);
  match.steer('a', 0, 1);
  assert.equal(match.find('a')!.facing, DOWN, 'turns at once, before the next tick');
});

test('players are sent only what they may see: the same kitchen for everyone', () => {
  const match = shift(['a', 'b']);
  match.addTicket('burger');
  const view = match.view();
  assert.equal(view.cooks.length, 2);
  assert.equal(view.tickets.length, 1);
  assert.ok(view.tiles.every((t) => t.item || t.n || t.fire || t.wash), 'only tiles with something on them');
  assert.ok(view.tiles.some((t) => t.item?.k === 'ext'));
  assert.deepEqual(JSON.parse(JSON.stringify(view)), view);
});

for (const kitchenId of KITCHEN_IDS) {
  test(`bots work the ${KITCHENS[kitchenId].name} usefully, but don't get three stars on their own`, () => {
    const ids = ['b1', 'b2'];
    const random = seeded(11);
    const match = new Match(ids, kitchenId, random);
    const bots = ids.map((id) => new Bot(id, random));
    run(match, 3 + SHIFT, () => bots.forEach((b) => b.think(match, bots)));
    assert.equal(match.phase, 'done');
    assert.ok(match.served >= 4, `served ${match.served}`);
    assert.ok(match.stars() >= 1, `$${match.money} of ${match.goals}`);
    assert.ok(match.stars() < 3, `$${match.money} of ${match.goals}`);
    assert.ok(match.fire.every((f) => f === 0), 'no fires left burning');
  });
}

test('a bot alone can still serve on its own', () => {
  const random = seeded(5);
  const match = new Match(['b'], 'corner', random);
  const bot = new Bot('b', random);
  run(match, 3 + 90, () => bot.think(match));
  assert.ok(match.served >= 2, `served ${match.served}`);
});

test('a bot puts out a fire', () => {
  const random = seeded(2);
  const match = shift(['b']);
  const grill = match.tile(0, 5);
  match.fire[grill] = 1;
  const bot = new Bot('b', random);
  run(match, 15, () => bot.think(match));
  assert.equal(match.fire[grill], 0);
});

// --- Sounds ---

const state = (changes: Partial<State> = {}): State => ({
  phase: 'shift', at: 0, clock: 100, kitchen: 'corner', tiles: [], tickets: [], money: 0, served: 0, missed: 0,
  goals: [30, 65, 105],
  cooks: [
    { id: 'a', x: 1.5, y: 2.5, facing: LEFT, held: null, using: false },
    { id: 'b', x: 5.5, y: 4.5, facing: DOWN, held: null, using: false },
  ],
  ...changes,
});

test('the order bell, the window ding, a fire and the end each have a sound', () => {
  const ticket = { id: 1, recipe: 'burger' as const, left: 90, patience: 90 };
  assert.deepEqual(cuesFor(state(), state({ tickets: [ticket] }), 'a'), ['bell']);
  assert.deepEqual(cuesFor(state({ tickets: [ticket] }), state({ served: 1, money: 10 }), 'a'), ['served']);
  assert.deepEqual(cuesFor(state({ tickets: [ticket] }), state({ missed: 1 }), 'a'), ['missed']);
  assert.deepEqual(cuesFor(state(), state({ tiles: [{ i: 65, fire: 1 }] }), 'a'), ['fire']);
  assert.deepEqual(cuesFor(state({ tiles: [{ i: 65, fire: 0.1 }] }), state(), 'a'), ['out']);
  assert.deepEqual(cuesFor(state({ clock: 0.05 }), state({ phase: 'done', clock: 8, money: 200 }), 'a'), ['great']);
  assert.deepEqual(cuesFor(state({ clock: 0.05 }), state({ phase: 'done', clock: 8, money: 40 }), 'a'), ['good']);
  assert.deepEqual(cuesFor(state({ clock: 0.05 }), state({ phase: 'done', clock: 8, money: 0 }), 'a'), ['flop']);
  const holding = state({ cooks: state().cooks.map((c) => ({ ...c, held: c.id === 'a' ? { k: 'ext' } as const : null })) });
  assert.deepEqual(cuesFor(state(), holding, 'a'), ['pickup']);
  assert.deepEqual(cuesFor(holding, state(), 'a'), ['drop']);
  assert.deepEqual(cuesFor(state(), holding, 'b'), []);
});

test('grills sizzle, fryers bubble, boards chop and fires ring the smoke alarm', () => {
  const k = kitchen('corner');
  const grill = 5 * k.cols;
  const fryer = 8 * k.cols + 1;
  const board = 2 * k.cols;
  assert.deepEqual([...loopsFor(state())], []);
  assert.deepEqual([...loopsFor(state({ tiles: [{ i: grill, item: { k: 'food', f: 'patty', s: 'raw', p: 0.2 } }] }))], ['sizzle']);
  assert.deepEqual([...loopsFor(state({ tiles: [{ i: fryer, item: { k: 'food', f: 'potato', s: 'chopped', p: 0.2 } }] }))], ['bubble']);
  assert.deepEqual([...loopsFor(state({ tiles: [{ i: grill, fire: 1 }] }))], ['alarm']);
  const chopping = state({
    tiles: [{ i: board, item: { k: 'food', f: 'potato', s: 'raw', p: 0.2 } }],
    cooks: state().cooks.map((c) => ({ ...c, using: c.id === 'a' })),
  });
  assert.deepEqual([...loopsFor(chopping)], ['chop']);
  assert.deepEqual([...loopsFor({ ...chopping, phase: 'done' })], []);
});
