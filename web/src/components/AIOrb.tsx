"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Mark } from "./Brand";
import { Timer } from "lucide-react";

export type OrbState = "idle" | "listening" | "processing" | "responding" | "error";
const status: Record<OrbState, string> = {
  idle: "Ready",
  listening: "Recording",
  processing: "Processing",
  responding: "Speaking",
  error: "Needs attention",
};

export const AIOrb = memo(function AIOrb({ state }: { state: OrbState }) {
  return (
    <div className="orb" data-state={state} aria-hidden="true">
      <Mark />
    </div>
  );
});

export function InterviewStatus({
  state,
  note,
  startedAt,
}: {
  state: OrbState;
  note?: string;
  startedAt: number | null;
}) {
  return (
    <div className="interviewer">
      <AIOrb state={state} />
      <div className="room-status" data-state={state}>
        <span role="status">
          <i />
          {note || status[state]}
        </span>
        {startedAt != null && <Elapsed start={startedAt} />}
      </div>
    </div>
  );
}
function Elapsed({ start }: { start: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const interval = setInterval(
      () => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000))),
      1000,
    );
    return () => clearInterval(interval);
  }, [start]);
  return (
    <span aria-label="Time on this question">
      <Timer size={14} />
      {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
    </span>
  );
}

// No analyser, no waveform. The MediaRecorder owns the stream and its lifetime.
export function AudioWaveform({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !window.AudioContext) return;
    let audio: AudioContext | undefined;
    let frame = 0,
      cancelled = false;
    async function connect() {
      if (!canvas || !context) return;
      try {
        audio = new AudioContext();
        const input = audio.createMediaStreamSource(stream);
        const analyser = audio.createAnalyser();
        analyser.fftSize = 1024;
        input.connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        await audio.resume();
        if (cancelled || audio.state !== "running") return;
        setAvailable(true);
        const ink = getComputedStyle(canvas).color;
        const reduced = matchMedia("(prefers-reduced-motion: reduce)");
        let last = 0;
        const render = (now: number) => {
          if (cancelled) return;
          frame = requestAnimationFrame(render);
          if (now - last < (reduced.matches ? 250 : 40)) return;
          last = now;
          analyser.getByteTimeDomainData(data);
          context.clearRect(0, 0, canvas.width, canvas.height);
          context.strokeStyle = ink;
          context.lineCap = "round";
          context.lineWidth = 3;
          context.beginPath();
          for (let i = 0; i < 64; i++) {
            let peak = 0;
            for (let n = 0; n < 16; n++) peak = Math.max(peak, Math.abs(data[i * 16 + n] - 128));
            const h = Math.min(28, peak * 0.65);
            context.moveTo(i * 6 + 2, 30 - h);
            context.lineTo(i * 6 + 2, 30 + h);
          }
          context.stroke();
        };
        frame = requestAnimationFrame(render);
      } catch {
        if (!cancelled) setAvailable(false);
      }
    }
    void connect();
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (audio && audio.state !== "closed") void audio.close().catch(() => {});
    };
  }, [stream]);
  return (
    <canvas
      className="audio-wave"
      hidden={!available}
      width={384}
      height={60}
      role="img"
      aria-label="Live microphone amplitude"
      ref={ref}
    />
  );
}
