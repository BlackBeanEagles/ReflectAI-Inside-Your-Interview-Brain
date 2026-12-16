"use client";
import { useState } from "react";
import Image from "next/image";
import { LayoutDashboard, FileCheck2, AudioLines, ChartNoAxesColumn } from "lucide-react";
import { SpotlightCard } from "./Studio";

const screens = [
  {
    key: "workspace",
    name: "Overview",
    icon: LayoutDashboard,
    description: "See your latest scores and the skill to work on next.",
  },
  {
    key: "match",
    name: "Job match",
    icon: FileCheck2,
    description: "Check your résumé against a posting and find the projects that support your answers.",
  },
  {
    key: "room",
    name: "Interview",
    icon: AudioLines,
    description: "Read the question, listen to it or record your answer at your own pace.",
  },
  {
    key: "report",
    name: "Report",
    icon: ChartNoAxesColumn,
    description: "Trace the overall score back to the individual criteria and pick an answer to retry.",
  },
];
export default function ProductTour() {
  const [choice, setChoice] = useState(0);
  const screen = screens[choice];
  return (
    <section id="preview" className="tour-showcase">
      <div>
        <p className="ri-eyebrow">Product tour</p>
        <h2 className="editorial">Your practice studio.</h2>
        <div className="tour-buttons" role="group" aria-label="Choose a product screenshot">
          {screens.map(({ name, key, icon: Icon }, i) => (
            <button type="button" key={key} onClick={() => setChoice(i)} aria-pressed={i === choice}>
              <Icon size={18} />
              {name}
            </button>
          ))}
        </div>
        <p aria-live="polite">{screen.description}</p>
      </div>
      <SpotlightCard className="tour-screen">
        <figure>
          <Image
            className="ri-enter"
            key={screen.key}
            src={"/" + screen.key + ".png"}
            width={1320}
            height={900}
            sizes="(max-width:760px) 94vw, 740px"
            alt={screen.name + " screen with a sample backend engineering profile"}
          />
          <figcaption>Sample session · {screen.name}</figcaption>
        </figure>
      </SpotlightCard>
    </section>
  );
}
