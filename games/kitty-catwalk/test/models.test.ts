import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createCat } from '../src/cat.ts';
import { COAT_COLORS, COAT_PATTERNS } from '../src/coats.ts';
import { buildItem, MODEL_IDS } from '../src/itemModels.ts';
import { getItem, ITEMS } from '../src/items.ts';
import { ItemPaint } from '../src/paint.ts';
import type { Paints } from '../src/paint.ts';

/** Paint pots that write down what's used, since real ones need a browser to draw on. */
function watch(id: string) {
  const colors = new Set<string>();
  const patterns = new Set<string>();
  const plain = new THREE.MeshBasicMaterial();
  const paints = {
    for: (item: Parameters<Paints['for']>[0]) => new ItemPaint(paints as unknown as Paints, item),
    cloth(a: string, b: string, pattern: string) { colors.add(a).add(b); patterns.add(pattern); return plain; },
    glass(a: string) { colors.add(a); return plain; },
    twinkle: () => new THREE.SpriteMaterial(),
  };
  return { colors, patterns, model: buildItem(id, paints as unknown as Paints) };
}

test('every item has a model, and every model is an item', () => {
  assert.deepEqual([...MODEL_IDS].sort(), ITEMS.map((i) => i.id).sort());
});

test('a model is painted with every color its item lists and no others, so clues match the pictures', () => {
  for (const { id, kind } of ITEMS) {
    const { colors, model } = watch(id);
    model.limb?.(-1);
    model.limb?.(1);
    assert.deepEqual([...colors].sort(), [...getItem(id).colors].sort(), id);
    assert.equal(!!model.limb, kind === 'pants' || kind === 'top', `${id}: pants have legs, tops have sleeves`);
  }
});

test('anything drawn with stripes or dots is tagged stripy or spotty', () => {
  for (const { id, look } of ITEMS) {
    const { patterns } = watch(id);
    if (patterns.has('stripes')) assert.ok(look.includes('stripy'), id);
    if (patterns.has('dots') || patterns.has('stars')) assert.ok(look.includes('spotty'), id);
  }
});

test('every coat looks different on the cat', () => {
  const cat = createCat({} as Paints);
  const looks = new Set<string>();
  for (const color of COAT_COLORS) {
    for (const pattern of COAT_PATTERNS) {
      cat.groom({ color, pattern });
      const drawn: string[] = [];
      cat.group.traverseVisible((node) => {
        if (node instanceof THREE.Mesh) drawn.push(`${node.id} ${(node.material as THREE.MeshLambertMaterial).color.getHexString()}`);
      });
      looks.add(drawn.join());
    }
  }
  assert.equal(looks.size, COAT_COLORS.length * COAT_PATTERNS.length);
});

test('fur marks on the chest go away under a top, whichever comes first, and come back', () => {
  const plain = new THREE.MeshBasicMaterial();
  const paints = {
    for: (item: Parameters<Paints['for']>[0]) => new ItemPaint(paints as unknown as Paints, item),
    cloth: () => plain, glass: () => plain, twinkle: () => new THREE.SpriteMaterial(),
  };
  const cat = createCat(paints as unknown as Paints);
  /** How many of the cat's own pieces show. */
  const showing = () => {
    let n = 0;
    cat.group.traverseVisible((node) => { if (node instanceof THREE.Mesh && node.material !== plain) n++; });
    return n;
  };
  cat.groom({ color: 'black', pattern: 'tuxedo' });
  const bare = showing();
  cat.wear('top', 'potion-vest');
  const dressed = showing();
  // The tummy patch and the chest mark.
  assert.equal(dressed, bare - 2);
  cat.groom({ color: 'black', pattern: 'plain' });
  cat.groom({ color: 'black', pattern: 'tuxedo' });
  assert.equal(showing(), dressed);
  cat.wear('top', null);
  assert.equal(showing(), bare);
});
