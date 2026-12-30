"use client";
import { localDate } from "@/lib/growth";
import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  FileText,
  GitFork,
  Lightbulb,
  MessageSquare,
  RotateCcw,
  Target,
} from "lucide-react";
import { useLearning } from "@/lib/learning";
import { patterns, projectRows, quoteFor, type Entry } from "@/lib/growth";
import { label, goal, signed } from "@/lib/rubric";
import type { CleanedResume } from "@/lib/types";
import { Mission } from "./PracticeEvidence";
import Retry from "./Retry";

export function IntelligenceMap({
  rows,
  initial,
  profiles,
  onSkill,
}: {
  rows: Entry[];
  initial?: string;
  profiles: Record<string, CleanedResume>;
  onSkill: (key: string) => void;
}) {
  const [selection, set] = useState(initial || rows[0].id);
  const [step, open] = useState("Answer");
  const [skill, choose] = useState("");
  const ws = useLearning();
  const row = rows.find((r) => r.id === selection) ?? rows[0];
  const { item, session, index } = row;
  const sessionRows = rows.filter((r) => r.session === session);
  const projects = projectRows(profiles[session.session_id], sessionRows);
  const linked = projects.filter((p) => p.links.some((link) => link.row === row));
  const key = Number.isFinite(item.scores[skill]) ? skill : goal(item)?.key;
  const note = key ? quoteFor(item, key) : null;
  const revision = ws?.revisions.find((r) => r.id === row.id);
  const after = key ? revision?.result.new_scores?.[key] : null;
  const repeats = patterns(rows).filter((g) => g.support.some((v) => v.row === row && v.skill === key));
  const at = note ? item.answer.indexOf(note.quote) : -1;
  const units = [
    {
      title: "Project",
      value: linked[0]?.name ?? (projects.length ? "No explicit mention" : "No linked profile"),
      icon: FileText,
    },
    {
      title: "Question",
      value: (item.round === "hr" ? "HR" : label(item.round)) + " · Q" + (index + 1),
      icon: MessageSquare,
    },
    { title: "Answer", value: item.final_score.toFixed(1) + " / 10", icon: BookOpen },
    {
      title: "Skill",
      value: key ? label(key) + " · " + item.scores[key].toFixed(1) : "No rubric",
      icon: GitFork,
    },
    { title: "Gap", value: item.feedback.weakness ? "Review feedback" : "No feedback", icon: Lightbulb },
    { title: "Practice", value: key ? "Try a mission" : "Review answer", icon: Target },
    {
      title: "Retry",
      value:
        after != null && key
          ? signed(after - item.scores[key]) + " points"
          : revision
            ? "Compared"
            : "Try again",
      icon: RotateCcw,
    },
  ];
  function select(id: string) {
    set(id);
    choose("");
    open("Answer");
  }
  return (
    <div className="intelligence">
      <div className="map-head">
        <h3 className="editorial">Interview Intelligence Map</h3>
        <label>
          Trace an answer
          <select value={row.id} onChange={(e) => select(e.target.value)}>
            {rows.map((r) => (
              <option key={r.id} value={r.id}>
                {localDate(r.session.created_at, true)} · Q{r.index + 1} · {r.item.question.slice(0, 55)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="explore-split">
        <div
          className="flow-list"
          role="group"
          aria-label="Inspect this answer’s connections"
          onKeyDown={(event) => {
            const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
            const index = buttons.indexOf(event.target as HTMLButtonElement);
            const offset = ["ArrowDown", "ArrowRight"].includes(event.key)
              ? 1
              : ["ArrowUp", "ArrowLeft"].includes(event.key)
                ? -1
                : 0;
            if (!offset || index < 0) return;
            event.preventDefault();
            const next = buttons[(index + offset + buttons.length) % buttons.length];
            next.focus();
            next.click();
          }}
        >
          {units.map(({ title, icon: Icon, value }) => (
            <button
              key={title}
              aria-controls="map-reading"
              aria-label={title + " " + value}
              aria-pressed={step === title}
              onClick={() => open(title)}
            >
              <Icon size={17} />
              <span>{title}</span>
              <small>{value}</small>
            </button>
          ))}
        </div>
        <div className="inspector" id="map-reading" key={row.id}>
          <p className="ri-eyebrow" role="status">
            {step} · {localDate(session.created_at)} · Question {index + 1}
          </p>
          {step === "Project" ? (
            <>
              <h3 className="editorial">Résumé connections</h3>
              <p className="hint">
                Only exact project names in a question or answer are linked. The profile belongs to this
                session and stays in this visit.
              </p>
              {!projects.length && (
                <p>
                  No projects are available for this interview. Include project names under Projects when
                  setting up your next interview.
                </p>
              )}
              {projects.map((p) => (
                <div className="project-detail" key={p.index}>
                  <h4>{p.name}</h4>
                  <p>{p.detail}</p>
                  <p className="hint">
                    Extracted skills named here · {p.skills.join(", ") || "None matched"}
                  </p>
                  {p.links.length ? (
                    p.links.map(({ row: r, source }) => (
                      <button key={r.id} className="inline-action" onClick={() => select(r.id)}>
                        Q{r.index + 1} · Named in {source} · {r.item.question}
                        <ArrowRight size={14} />
                      </button>
                    ))
                  ) : (
                    <p className="hint">No direct mention in this interview.</p>
                  )}
                </div>
              ))}
            </>
          ) : (
            <>
              <h3 className="editorial">{item.question}</h3>
              {step === "Question" && (
                <p>
                  {label(item.round)} round ·{" "}
                  {linked.length
                    ? "Project mention in this exchange: " + linked.map((p) => p.name).join(", ")
                    : "No project link confirmed."}
                </p>
              )}
              {step !== "Retry" && (
                <blockquote className="quoted-answer">
                  {note && at >= 0 && step !== "Question" ? (
                    <>
                      {item.answer.slice(0, at)}
                      <mark>{note.quote}</mark>
                      {item.answer.slice(at + note.quote.length)}
                    </>
                  ) : (
                    item.answer
                  )}
                </blockquote>
              )}
              {["Answer", "Skill", "Gap", "Practice"].includes(step) && (
                <>
                  <div className="skill-tags">
                    {Object.entries(item.scores)
                      .filter(([, v]) => Number.isFinite(v))
                      .map(([k, v]) => (
                        <button
                          key={k}
                          aria-pressed={key === k}
                          onClick={() => {
                            choose(k);
                            open("Skill");
                          }}
                        >
                          {label(k)} {v.toFixed(1)}
                        </button>
                      ))}
                  </div>
                  {note && (
                    <p>
                      <b>AI interpretation · {key && label(key)}</b> · {note.reason}
                    </p>
                  )}
                  {step === "Skill" && key && (
                    <button className="inline-action" onClick={() => onSkill(key)}>
                      Inspect all {label(key).toLowerCase()} scores <ArrowRight size={15} />
                    </button>
                  )}
                  {step === "Answer" && item.feedback.strength && (
                    <p>
                      <b>What worked</b> · {item.feedback.strength}
                    </p>
                  )}
                  {["Gap", "Skill", "Answer"].includes(step) && (
                    <p>
                      <b>Answer feedback</b> · {item.feedback.weakness || "No specific weakness reported."}
                    </p>
                  )}
                  {step === "Gap" && (
                    <>
                      {repeats.map((g) => (
                        <div key={g.key} className="project-detail">
                          <b>
                            {g.name} · {g.support.length} answers
                          </b>
                          <p>{g.exercise}</p>
                          {g.support.map(({ row: r }) => (
                            <button className="inline-action" key={r.id} onClick={() => select(r.id)}>
                              {localDate(r.session.created_at)} · Q{r.index + 1} ·{" "}
                              {r.item.answer.slice(0, 70)}
                            </button>
                          ))}
                        </div>
                      ))}
                      {!repeats.length && (
                        <p className="hint">No repeat established for this skill and answer.</p>
                      )}
                    </>
                  )}
                  {step === "Practice" && key && <Mission row={row} skill={key} />}
                </>
              )}
              {step === "Retry" ? (
                <>
                  <p className="hint">
                    Revisions are kept only during this visit. Your report keeps its original scores.
                  </p>
                  <Retry
                    key={row.id}
                    item={item}
                    id={row.id}
                    focusKey={key}
                    language={session.report.language ?? undefined}
                  />
                </>
              ) : (
                <button
                  className="inline-action"
                  onClick={() => open(units[units.findIndex((u) => u.title === step) + 1].title)}
                >
                  Next · {units[units.findIndex((u) => u.title === step) + 1].title}
                  <ArrowRight size={15} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
