/**
 * A stand-in for the browser's canvases, for tests that draw the map: `import './canvas.ts'`. The map's
 * surfaces are painted on canvases, which there are none of here, and nothing looks at what's on them. So each
 * one stays a single pixel whatever size it's asked for: going over millions of made-up pixels took longer than
 * everything those tests check.
 */
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
const canvas = () => Object.defineProperties({ getContext: () => pen }, {
  width: { get: () => 1, set: () => {} },
  height: { get: () => 1, set: () => {} },
});
(globalThis as { document?: unknown }).document = { createElement: canvas };
