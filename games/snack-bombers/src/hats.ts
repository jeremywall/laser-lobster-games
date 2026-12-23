/** The silly hats, in the order the state numbers them. What they look like is in gull.ts. */
export const HATS = [
  { id: 'propeller', name: 'Propeller', icon: '🚁' },
  { id: 'pirate', name: 'Pirate', icon: '🏴‍☠️' },
  { id: 'traffic', name: 'Traffic cone', icon: '🚧' },
  { id: 'chef', name: 'Chef', icon: '🧑‍🍳' },
  { id: 'crown', name: 'Crown', icon: '👑' },
  { id: 'cowboy', name: 'Cowboy', icon: '🤠' },
  { id: 'party', name: 'Party', icon: '🥳' },
  { id: 'duck', name: 'Rubber duck', icon: '🦆' },
] as const;

export const isHat = (hat: unknown): hat is number => Number.isInteger(hat) && (hat as number) >= 0 && (hat as number) < HATS.length;
