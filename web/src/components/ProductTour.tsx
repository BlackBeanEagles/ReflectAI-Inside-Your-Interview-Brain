"use client";
import { useState } from "react";
import Image from "next/image";
import {
  GitFork,
  MessageSquareText,
  Repeat2,
  LayoutDashboard,
  FileCheck2,
  AudioLines,
  ChartNoAxesColumn,
} from "lucide-react";
import { Panel } from "./Studio";

import workspace from "../../public/workspace.png";
import match from "../../public/match.png";
import room from "../../public/room.png";
import feedback from "../../public/feedback.png";
import report from "../../public/report.png";
import replay from "../../public/replay.png";
import map from "../../public/intelligence.png";

const screens = [
  {
    key: "workspace",
    image: workspace,
    name: "Overview",
    icon: LayoutDashboard,
    description: "See your latest scores and the skill to work on next.",
  },
  {
    key: "match",
    image: match,
    name: "Job match",
    icon: FileCheck2,
    description: "Check your résumé against a posting and find the projects that support your answers.",
  },
  {
    key: "room",
    image: room,
    name: "Interview",
    icon: AudioLines,
    description: "Read the question, listen to it or record your answer at your own pace.",
  },
  {
    key: "feedback",
    image: feedback,
    name: "Feedback",
    icon: MessageSquareText,
    description: "Read the evaluation of a single answer and decide what to keep or change.",
  },
  {
    key: "report",
    image: report,
    name: "Report",
    icon: ChartNoAxesColumn,
    description: "Trace the overall score back to the individual criteria and pick an answer to retry.",
  },
  {
    key: "map",
    image: map,
    name: "Intelligence map",
    icon: GitFork,
    description:
      "Trace a question to a project, inspect your exact words and see how the feedback informs your next mission.",
  },
  {
    key: "replay",
    image: replay,
    name: "Replay",
    icon: Repeat2,
    description: "See the original and the revision together, then check which scores moved.",
  },
];
export default function ProductTour() {
  const [choice, setChoice] = useState(0);
  const screen = screens[choice];
  return (
    <section id="preview" className="tour-showcase">
      <div>
        <p className="kicker">Product tour</p>
        <h2>
          Your practice <em>workspace.</em>
        </h2>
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
      <Panel className="tour-screen">
        <figure>
          <Image
            className="ri-enter"
            key={screen.key}
            src={screen.image}
            width={1320}
            height={900}
            sizes="(max-width:760px) 94vw, 740px"
            alt={screen.name + " screen with a sample backend engineering profile"}
          />
          <figcaption>
            <span>Sample session · {screen.name}</span>
            <a
              href={screen.image.src}
              target="_blank"
              rel="noopener"
              aria-label={"Open full-size " + screen.name + " screenshot in a new tab"}
            >
              Full size ↗
            </a>
          </figcaption>
        </figure>
      </Panel>
    </section>
  );
}
