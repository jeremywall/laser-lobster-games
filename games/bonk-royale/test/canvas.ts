/** Just enough of a browser's canvas to build a map in the tests. Nothing is really painted. */
export function pretendCanvas(): void {
  const g: unknown = new Proxy(() => {}, {
    get: (_, name) => {
      if (name === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
      return name === Symbol.toPrimitive ? () => 0 : g;
    },
    set: () => true,
    apply: () => g,
  });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => g }) } });
}
