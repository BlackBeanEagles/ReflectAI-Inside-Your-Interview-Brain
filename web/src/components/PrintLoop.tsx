// A static line engraving. The spacing between impressions opens at each turn.
export function PrintLoop() {
  return (
    <svg viewBox="0 0 680 550" className="print-loop" aria-hidden="true" fill="none" stroke="currentColor">
      {Array.from({ length: 40 }, (_, i) => {
        const n = i / 39;
        return (
          <path
            key={i}
            strokeWidth={1.15}
            d={`M ${50 + n * 147} ${398 - 55 * n}
 C ${-21 + 157 * n} ${226 + 112 * n}, ${425 - 74 * n} ${-100 + 270 * n}, ${584 - 58 * n} ${85 + 39 * n}
 C ${765 - 139 * n} ${296 - 63 * n}, ${241 + 43 * n} ${651 - 262 * n}, ${50 + 147 * n} ${398 - 55 * n}Z`}
          />
        );
      })}
    </svg>
  );
}
