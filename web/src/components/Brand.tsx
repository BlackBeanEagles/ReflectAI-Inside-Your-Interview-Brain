import Link from "next/link";

export function Mark() {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
      {[0, 45, 90, 135].map((angle) => (
        <ellipse
          key={angle}
          cx="18"
          cy="18"
          rx="6.9"
          ry="16.4"
          stroke="currentColor"
          strokeWidth="2.1"
          transform={"rotate(" + angle + " 18 18)"}
        />
      ))}
    </svg>
  );
}
export function Brand() {
  return (
    <Link className="brand" href="/">
      <Mark />
      ReflectAI
    </Link>
  );
}
