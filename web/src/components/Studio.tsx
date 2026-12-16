"use client";
import { useEffect, useRef, type ReactNode } from "react";

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={"paper-panel " + className}>{children}</div>;
}

export function SectionReveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.IntersectionObserver || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          el.classList.add("enter-view");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px 32px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className={className} ref={ref}>
      {children}
    </div>
  );
}

export function ReadinessRing({
  score,
  max = 10,
  title = "Practice score",
}: {
  score: number | null;
  max?: number;
  title?: string;
}) {
  const fraction = score === null ? 0 : Math.min(1, Math.max(0, score / max));
  return (
    <div
      className="score-dial"
      role="img"
      aria-label={title + (score == null ? " unavailable" : " " + score + " out of " + max)}
    >
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r="51" fill="none" stroke="var(--ri-track)" strokeWidth="8" />
        <circle
          className="ring-progress"
          cx="60"
          cy="60"
          r="51"
          fill="none"
          stroke="var(--ri-accent)"
          strokeWidth="8"
          pathLength="100"
          strokeLinecap={fraction ? "round" : "butt"}
          strokeDasharray="100"
          strokeDashoffset={100 - 100 * fraction}
          transform="rotate(-90 60 60)"
        />
        <circle
          cx="60"
          cy="60"
          r="41"
          fill="none"
          stroke="var(--ri-border-strong)"
          strokeWidth="2.7"
          strokeDasharray=".8 4.1"
        />
      </svg>
      <span>
        {score == null ? "—" : score.toFixed(max === 10 ? 1 : 0)}
        <small>/{max}</small>
      </span>
    </div>
  );
}
