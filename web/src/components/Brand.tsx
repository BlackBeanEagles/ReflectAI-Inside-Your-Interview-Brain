import Link from "next/link";

export function Mark() {
  return (
    <svg viewBox="0 0 36 36" fill="currentColor" aria-hidden="true">
      <path d="M2 12C2 5.9 6.9 1 13 1H21.5C28.4 1 34 6.6 34 13.5C34 18.4 31.2 22.6 26.8 24.8L34.7 35H24.2L11.4 18H21.5A4.5 4.5 0 1 0 21.5 9H13A3 3 0 0 0 10 12V25C10 30 6.7 34.1 2 35Z" />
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
