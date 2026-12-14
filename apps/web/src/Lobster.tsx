/** Stand-in mascot until Levi's drawing is ready. Swap the shapes, keep the props. */
export function Lobster({ color, lasers = false }: { color: string; lasers?: boolean }) {
  return (
    <svg className="lobster" viewBox="0 0 200 200" aria-hidden="true" style={{ color }}>
      {lasers && (
        <g className="lasers" stroke="#c6ff3d" strokeWidth="7" strokeLinecap="round">
          <path d="M84 62 L-416 -538" />
          <path d="M116 62 L616 -538" />
        </g>
      )}
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        <path strokeWidth="4" d="M88 74 Q70 30 40 22 M112 74 Q130 30 160 22" />
        <path strokeWidth="7" d="M72 118 L46 128 M72 132 L50 148 M128 118 L154 128 M128 132 L150 148" />
        <path strokeWidth="12" d="M74 100 Q44 104 38 82 M126 100 Q156 104 162 82" />
        <path strokeWidth="8" d="M86 76 L84 62 M114 76 L116 62" />
      </g>
      <g fill="currentColor">
        <path d="M38 88 C12 84 8 52 26 38 C28 50 32 56 38 60 C40 52 46 46 56 44 C64 64 58 84 38 88Z" />
        <path d="M162 88 C188 84 192 52 174 38 C172 50 168 56 162 60 C160 52 154 46 144 44 C136 64 142 84 162 88Z" />
        <path d="M100 158 L70 190 Q86 198 100 188 Q114 198 130 190Z" />
        <ellipse cx="100" cy="122" rx="34" ry="50" />
      </g>
      <g fill="none" stroke="#04182a" strokeLinecap="round" strokeWidth="4" opacity=".35">
        <path d="M74 138 Q100 150 126 138 M80 153 Q100 163 120 153" />
      </g>
      <path d="M88 110 Q100 122 112 110" fill="none" stroke="#04182a" strokeWidth="5" strokeLinecap="round" />
      <g>
        <circle cx="84" cy="60" r="12" fill="#fff" /><circle cx="116" cy="60" r="12" fill="#fff" />
        <circle cx="85" cy="60" r="5.5" fill="#04182a" /><circle cx="115" cy="60" r="5.5" fill="#04182a" />
      </g>
    </svg>
  );
}
