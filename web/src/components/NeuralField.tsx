"use client";

import Image from "next/image";
import { useState } from "react";
import { Layers, ScanLine, Pause, Play, Network } from "lucide-react";
import { AuroraBackground, ParticleField } from "./Studio";
import { guidance } from "@/lib/rubric";

export function NeuralField() {
  const [paused, setPaused] = useState(false);
  const [active, setActive] = useState("");
  return (
    <div className="neural-scene" data-paused={paused}>
      <AuroraBackground />
      <ParticleField paused={paused} />
      <div className="brain-stage">
        <div className="brain-light" />
        <div className="orbit orbit-one" />
        <div className="orbit orbit-two" />
        <Image
          className="neural-brain"
          alt=""
          src="/neural-brain.png"
          width={1254}
          height={1254}
          sizes="(max-width: 760px) 84vw, (max-width: 1400px) 42vw, 610px"
          quality={75}
          priority
        />
        {[
          { name: "Clarity", icon: ScanLine },
          { name: "Structure", icon: Layers },
          { name: "Depth", icon: Network },
        ].map(({ name, icon: Icon }) => (
          <div className={"skill-pin pin-" + name.toLowerCase()} key={name}>
            <button
              type="button"
              aria-expanded={active === name}
              aria-controls={"tip-" + name}
              onClick={() => setActive(active === name ? "" : name)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setActive("");
              }}
              onBlur={() => setActive("")}
            >
              <Icon size={16} />
              {name}
            </button>
            <span className="tip" id={"tip-" + name} hidden={active !== name}>
              {guidance[name.toLowerCase()]}
            </span>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="motion-switch"
        aria-label={paused ? "Play background motion" : "Pause background motion"}
        onClick={() => setPaused((p) => !p)}
      >
        {paused ? <Play size={13} /> : <Pause size={13} />}
      </button>
    </div>
  );
}
