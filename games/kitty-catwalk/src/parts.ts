/**
 * The eight parts of the cat to dress. "Left" and "right" are as you see them on screen, with the
 * cat facing you. It stands on its back legs, so its front paws are its hands. They get shoes too.
 */
export const PARTS = ['head', 'top', 'pants', 'tail', 'frontLeft', 'frontRight', 'backLeft', 'backRight'] as const;
export type PartId = (typeof PARTS)[number];

/** What kind of item goes on a part. All four feet share the shoes. */
export type Kind = 'head' | 'top' | 'pants' | 'tail' | 'shoe';

export const FEET = ['frontLeft', 'frontRight', 'backLeft', 'backRight'] as const satisfies readonly PartId[];
export type FootId = (typeof FEET)[number];

export const isFoot = (part: PartId): part is FootId => (FEET as readonly PartId[]).includes(part);
export const kindOf = (part: PartId): Kind => (isFoot(part) ? 'shoe' : (part as Kind));
export const isPart = (value: unknown): value is PartId => (PARTS as readonly unknown[]).includes(value);

export const PART_NAMES: Record<PartId, string> = {
  head: 'Head',
  top: 'Top',
  pants: 'Pants',
  tail: 'Tail',
  frontLeft: 'Front left paw',
  frontRight: 'Front right paw',
  backLeft: 'Back left paw',
  backRight: 'Back right paw',
};

/** One thing for each part. */
export type PerPart<T> = Record<PartId, T>;

export function perPart<T>(make: (part: PartId) => T): PerPart<T> {
  return Object.fromEntries(PARTS.map((part) => [part, make(part)])) as PerPart<T>;
}
