"use client";
import { useTheme } from "@/lib/theme";
import { Panel } from "./Studio";
import { useState } from "react";
import Link from "next/link";
import {
  Moon,
  Sun,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";

const examples = [
  {
    type: "Behavioural",
    question: "Tell me about a time you took ownership of a problem.",
    first: "Our team had a lot of issues with slow page loads. We worked together and made the site faster.",
    edit: "I traced the slowdown to oversized images and led a switch to WebP.",
    end: " Page load time dropped from 4.2 to 1.8 seconds.",
    why: "The second answer names the decision you made and backs it up with a measurable result.",
    before: "5.5",
    after: "8.0",
    focus: "Structure",
    change: "5 → 8",
  },
  {
    type: "Technical",
    question: "Why did you choose a cache for the product catalogue?",
    first: "A cache is fast and it helps us avoid hitting the database so often.",
    edit: "Most reads repeated the same product lookup. I cached those results for 60 seconds.",
    end: " I kept stock checks uncached because stale inventory could cause overselling.",
    why: "You tied the design to the read pattern and explained where stale data would be costly.",
    before: "6.0",
    after: "8.5",
    focus: "Depth",
    change: "4 → 9",
  },
  {
    type: "Pressure",
    question: "Can two different keys have the same hash?",
    first: "It depends on the system, but I think it might happen sometimes.",
    edit: "Yes. That’s a hash collision.",
    end: " A hash table can compare the original keys in the same bucket to tell them apart.",
    why: "The revised answer starts with the conclusion, names the concept and gives one specific resolution.",
    before: "5.0",
    after: "8.0",
    focus: "Precision",
    change: "4 → 8",
  },
];
export function AnswerStudy() {
  const [retry, setRetry] = useState(false);
  const sample = examples[0];
  return (
    <div className="study" aria-label="Sample answer review" role="group">
      <article className="manuscript">
        <div className="byline">
          <span>
            <Layers size={16} /> Sample interview
          </span>{" "}
          <span>01 / HR</span>
        </div>
        <h2>{sample.question}</h2>
        <div className="study-tabs">
          <button aria-pressed={!retry} onClick={() => setRetry(false)}>
            First answer
          </button>
          <button aria-pressed={retry} onClick={() => setRetry(true)}>
            Revision
          </button>
        </div>
        <blockquote aria-live="polite" className="ri-enter" key={String(retry)}>
          {retry ? (
            <>
              {sample.edit} <mark>{sample.end}</mark>
            </>
          ) : (
            <>
              Our team had a lot of issues with slow page loads. <mark>We worked together</mark> and made the
              site faster.
            </>
          )}
        </blockquote>
      </article>
      <aside className="margin-note" aria-live="polite">
        <p>
          <span aria-hidden="true">✳</span> {retry ? "What changed" : "Coach’s note"}
        </p>
        {retry
          ? "Now we know what you changed and how much faster the page loaded."
          : "“We” leaves your role unclear. Name one decision you made and its result."}
        <button onClick={() => setRetry(!retry)}>
          {retry ? "See first answer" : "See the revision"}
          <ArrowRight size={15} />
        </button>
      </aside>
    </div>
  );
}

export function Entry() {
  const { user } = useAuth();
  const { theme, toggle } = useTheme();
  return (
    <div className="entry">
      <button
        className="theme-switch"
        onClick={toggle}
        aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
      >
        {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
      </button>
      {!user && <Link href="/login">Log in</Link>}
      <Link className="workspace-link" href="/overview">
        Workspace <ArrowRight size={16} />
      </Link>
    </div>
  );
}
export function Example() {
  const [index, setIndex] = useState(0);
  const item = examples[index];
  return (
    <section id="replay" aria-label="Illustrative interview replay">
      <Panel className="demo">
        <div className="demo-heading">
          <span className="demo-icon">
            <Layers size={18} />
          </span>
          <h2>Replay studio</h2>
          <span className="sample">Illustrative scores</span>
          <div className="stepper">
            <button aria-label="Previous example" onClick={() => setIndex((index + 2) % 3)}>
              <ChevronLeft size={16} />
            </button>
            <span>{index + 1} / 3</span>
            <button aria-label="Next example" onClick={() => setIndex((index + 1) % 3)}>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
        <div className="demo-body" aria-live="polite">
          <div className="demo-question">
            <div>
              <div className="ri-eyebrow">{item.type} question</div>
              <h3>{item.question}</h3>
            </div>
            <span className="lift">
              <ArrowUpRight size={16} strokeWidth={2.4} /> +
              {(Number(item.after) - Number(item.before)).toFixed(1)} points
            </span>
          </div>
          <div className="answer-pair">
            <div>
              <div className="attempt">
                <span className="dot" />
                First attempt{" "}
                <b>
                  {item.before}
                  <small>/10</small>
                </b>
              </div>
              <p>{item.first}</p>
            </div>
            <div>
              <div className="attempt">
                <CheckCircle2 size={16} />
                Revised answer{" "}
                <b>
                  {item.after}
                  <small>/10</small>
                </b>
              </div>
              <p>
                <mark className="evidence">{item.edit}</mark>
                {item.end}
              </p>
            </div>
          </div>
          <div className="coach-line">
            <Sparkles size={19} />
            <div>
              <b>
                {item.focus} &nbsp;{item.change}
              </b>
              <p>{item.why}</p>
            </div>
          </div>
        </div>
      </Panel>
    </section>
  );
}
