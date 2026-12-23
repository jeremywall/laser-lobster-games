/**
 * Who comes to look, and what they say about it. Each animal has its own way of taking things in: see how they move in
 * crowd.ts. `@` is whoever they're watching.
 */

export type Animal =
  | 'elephant' | 'giraffe' | 'rabbit' | 'lion' | 'penguin' | 'bear' | 'pig' | 'owl' | 'ducklings' | 'cat';

/**
 * The visitors in the order they get a place, so a narrow screen still has the ones worth watching. `at` is where they
 * stand, from left to right.
 */
export const VISITORS: readonly { animal: Animal; at: number }[] = [
  { animal: 'penguin', at: 4 }, { animal: 'cat', at: 9 }, { animal: 'ducklings', at: 7 }, { animal: 'giraffe', at: 2 },
  { animal: 'penguin', at: 5 }, { animal: 'lion', at: 8 }, { animal: 'elephant', at: 1 }, { animal: 'pig', at: 6 },
  { animal: 'bear', at: 11 }, { animal: 'rabbit', at: 3 }, { animal: 'giraffe', at: 10 }, { animal: 'owl', at: 0 },
];

/** With nothing to watch, with something to cheer, or with nobody doing the sign for far too long. */
export type Mood = 'bored' | 'happy' | 'refund';

/** How long nobody can be doing the sign before the penguins ask for their money back, in seconds. */
export const REFUND_AFTER = 6;

const ANYONE = {
  bored: ['Is this one broken?', 'Can it see us?', 'Tap the glass.', 'Mine sleeps all day too.', 'So little fur!', 'Which one is the boss?', 'Do they bite?', 'I read they love toast.'],
  happy: ['Look at @ go!', 'Good human, @!', 'So lifelike, @!', 'Peanuts for @!', '@ is doing it!', 'Aww, clever @!'],
};
const LINES: Partial<Record<Animal, Record<Mood, readonly string[]>>> = {
  penguin: {
    bored: ['We dressed up for this.', 'Is there a show at four?', 'Fish. They need fish.'],
    happy: ['Worth every fish, @!', 'Bravo, @! Encore!', 'We’ll take two tickets!'],
    refund: ['We want our money back!', 'Refund, please!', 'We paid forty fish for this!', 'Where’s the manager?'],
  },
  giraffe: {
    bored: ['I can see the next room from here.', 'What’s that on the floor?', 'They looked taller in the brochure.'],
    happy: ['I can see @ from here!', 'Great view of @!', 'Up here, @! Look up!'],
    refund: ['I can see everyone doing nothing.'],
  },
  ducklings: {
    bored: ['Teacher! Teacher! It’s asleep!', 'Are we there yet?', 'I need the potty!', 'Can we go to the gift shop?'],
    happy: ['Quack! Look at @!', 'Teacher! Can we keep @?', '@! @! @! @!', 'I’m going to draw @!'],
    refund: ['Teacher! They’re not doing anything!'],
  },
  cat: {
    bored: ['Typical.', 'I came for the box.', 'Hmph.', 'I could do that. I won’t.'],
    happy: ['I’ve seen better, @.', '@ only wants the peanuts.', 'Is that it, @?', 'Mine does that at 5 a.m.'],
    refund: ['Told you.', 'This is my favorite part.'],
  },
};

/** Something for this animal to say. With nobody doing the sign, only some of them have an opinion. */
export function lineFor(animal: Animal, mood: Mood, name: string, random: () => number = Math.random): string {
  const own = LINES[animal]?.[mood];
  const lines = own ?? ANYONE[mood === 'happy' ? 'happy' : 'bored'];
  return lines[Math.floor(random() * lines.length)]!.replaceAll('@', () => name);
}

/** Who says it, as a place in the list of who's here: the penguins, if they're after a refund. */
export function speakerFor(here: readonly Animal[], mood: Mood, random: () => number = Math.random): number {
  const pick = (list: number[]) => list[Math.floor(random() * list.length)] ?? 0;
  const all = here.map((_, i) => i);
  const penguins = all.filter((i) => here[i] === 'penguin');
  if (mood === 'refund' && penguins.length > 0) return pick(penguins);
  // The ones with something of their own to say get two turns each.
  return pick(all.flatMap((i) => (LINES[here[i]!] ? [i, i] : [i])));
}
