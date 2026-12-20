import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, nameProblem } from '../src/index.ts';

const check = (raw: string) => nameProblem(cleanName(raw));

test('empty names are still empty', () => {
  assert.equal(check(''), 'empty');
  assert.equal(check('   '), 'empty');
  assert.equal(check(' ​ '), 'empty');
});

test('plain rude names are refused', () => {
  for (const name of ['fuck', 'Shit', 'BITCH', 'cunt', 'Whore', 'slut', 'bastard', 'Dick', 'Big Dick', 'asshole', 'Pussy', 'cock']) {
    assert.equal(check(name), 'rude', name);
  }
});

test('disguised rude names are refused', () => {
  const tricks = [
    'sh1t', '$hit', 'b1tch', 'a$$hole', 'c0ck', 'fvck', // look-alike letters
    'fuuuuck', 'shiiiit', // repeated letters
    'f u c k', 'f.u.c.k', 'F-U-C-K', 's_h_i_t', 'fu ck', 'sh.it', // spaced out
    'fück', 'shït', 'ｆｕｃｋ', 'ѕһіt', '𝐟𝐮𝐜𝐤', // accents and Unicode look-alikes
    'phuck', 'xXfuckXx', 'Shitty Bob',
  ];
  for (const name of tricks) assert.equal(check(name), 'rude', name);
});

test('innocent names that look a bit rude are allowed', () => {
  const fine = [
    'Cassie', 'Dickens', 'Scunthorpe', 'Shitake', 'Shiitake', 'Hancock', 'Essex', 'Sussex',
    'Assassin', 'Cockatoo', 'Peacock', 'Grape', 'Therapist', 'Bass', 'Glass', 'Class', 'Pass',
    'Analyst', 'Kitty', 'Pussycat', 'Lobster', 'Taco', 'Bonk', 'Turd Toss', 'Cumin', 'Cockpit',
    'Dickson', 'Harshit', 'Cucumber', 'Classic', 'Mississippi', 'Hitchcock', 'Raccoon',
    'Titanic', 'Scrape', 'Arsenal', 'Shuttlecock', 'Ana Lopez', 'Sassy', 'Molasses',
  ];
  for (const name of fine) assert.equal(check(name), null, name);
});

test('ordinary names are allowed', () => {
  const fine = [
    'Sam', 'Mia', 'Jo', 'A', 'Grandma', 'Uncle Bob', 'Sir Pinch', 'Laser Pro', 'Zoë', 'José',
    'Mr. Claws', 'Lil B', 'x_x', 'Player 2', 'Nana', 'Ella-Rose', 'R2-D2', 'K.C.', 'Bea',
  ];
  for (const name of fine) assert.equal(check(name), null, name);
});
