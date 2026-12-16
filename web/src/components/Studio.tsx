"use client";
import { useEffect, useRef, useId, type ReactNode, type PointerEvent } from "react";

export function AuroraBackground() {
  return (
    <div aria-hidden className="aurora">
      <i />
      <i />
      <i />
    </div>
  );
}

function point(e: PointerEvent<HTMLDivElement>) {
  if (e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--px", e.clientX - box.left + "px");
  e.currentTarget.style.setProperty("--py", e.clientY - box.top + "px");
}
export function SpotlightCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={"glass spotlight " + className} onPointerMove={point}>
      {children}
    </div>
  );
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

// Draw a sparse field at capped resolution and frame rate. Only nearby nodes link.
export function ParticleField({ paused = false }: { paused?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !window.ResizeObserver || !window.IntersectionObserver) return;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: 0, y: 0 };
    let w = 0,
      h = 0,
      raf = 0,
      prev = 0,
      visible = true;
    let seed = 93;
    function random() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    const pts = Array.from({ length: 128 }, () => ({
      x: random(),
      y: random(),
      d: random(),
      phase: random() * 6.28,
    }));
    const draw = (time: number) => {
      const moving = !paused && !mq.matches;
      if (moving && visible && !document.hidden) raf = requestAnimationFrame(draw);
      if (time && time - prev < (w < 650 ? 65 : 40)) return;
      prev = time;
      ctx.clearRect(0, 0, w, h);
      const t = moving ? time * 0.00022 : 0;
      const points = pts.slice(0, Math.min(128, Math.floor(w / 11) + 10)).map((p) => ({
        x: p.x * w + Math.sin(t + p.phase) * 14 + pointer.x * p.d,
        y: p.y * h + Math.cos(t * 1.2 + p.phase) * 16 + pointer.y * p.d,
        d: p.d,
      }));
      const range = Math.min(w * 0.23, 141);
      points.forEach(({ x, y, d }, i) => {
        ctx.fillStyle = i % 3 ? "#ae9bff" : "#52daff";
        ctx.globalAlpha = 0.18 + d * 0.69;
        ctx.beginPath();
        ctx.arc(x, y, 0.4 + d * 1.2, 0, Math.PI * 2);
        ctx.fill();
        if (d < 0.23) return;
        for (let j = 0; j < i; j++) {
          const p = points[j],
            dist = (x - p.x) ** 2 + (y - p.y) ** 2;
          if (dist >= range ** 2) continue;
          ctx.globalAlpha = (1 - dist / (range * range)) * 0.24;
          ctx.strokeStyle = "#819bef";
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
      });
    };
    const refresh = () => {
      cancelAnimationFrame(raf);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const scale = Math.min(devicePixelRatio, w < 650 ? 1 : 1.5);
      canvas.width = Math.floor(w * scale);
      canvas.height = Math.floor(h * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      draw(0);
    };
    function move(e: globalThis.PointerEvent) {
      if (e.pointerType !== "mouse" || paused || mq.matches || !visible) return;
      pointer.x = (e.clientX / innerWidth - 0.5) * 24;
      pointer.y = (e.clientY / innerHeight - 0.5) * 20;
    }
    const size = new ResizeObserver(refresh);
    size.observe(canvas);
    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    view.observe(canvas);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", refresh);
    mq.addEventListener("change", refresh);
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      view.disconnect();
      mq.removeEventListener("change", refresh);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [paused]);
  return <canvas aria-hidden className="particle-field" ref={ref} />;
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
  const id = useId();
  const fraction = score === null ? 0 : Math.min(1, Math.max(0, score / max));
  return (
    <div
      className="score-dial"
      role="img"
      aria-label={title + (score == null ? " unavailable" : " " + score + " out of " + max)}
    >
      <svg viewBox="0 0 120 120" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#ad83ff" />
            <stop offset=".52" stopColor="#7764ff" />
            <stop offset="1" stopColor="#35c9f5" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r="51" fill="none" stroke="var(--ri-track)" strokeWidth="8" />
        <circle
          className="ring-progress"
          cx="60"
          cy="60"
          r="51"
          fill="none"
          stroke={"url(#" + id + ")"}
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
