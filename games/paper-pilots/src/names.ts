/** The five areas between the mail room and the window. By themselves here, since the manifest needs them and the site loads that for every game. */

export const AREAS = ['cubicles', 'break', 'copy', 'boss', 'server'] as const;
export type AreaName = (typeof AREAS)[number];
export const AREA_LOOKS: Record<AreaName, { name: string; emoji: string }> = {
  cubicles: { name: 'Cubicles', emoji: '🗄️' },
  break: { name: 'Break room', emoji: '☕' },
  copy: { name: 'Copy room', emoji: '🖨️' },
  boss: { name: 'Boss’s office', emoji: '⛳' },
  server: { name: 'Server room', emoji: '💾' },
};
