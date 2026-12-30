"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BookOpen,
  ChartNoAxesColumn,
  Fingerprint,
  GitFork,
  Target,
  RotateCcw,
  ChevronRight,
} from "lucide-react";
import { label, signed, goal } from "@/lib/rubric";
import { useLearning } from "@/lib/learning";
import { mission, originals, patterns, quoteFor, skillRows, skillSummary, type Entry } from "@/lib/growth";
import { SkillChange, Trend } from "./PracticeSignals";
import { PrintLoop } from "./PrintLoop";
import { IntelligenceMap } from "./IntelligenceMap";
import { AnswerRecord, Mission } from "./PracticeEvidence";

function SkillExplorer({ rows, initial }: { rows: Entry[]; initial: string }) {
  const [choice, select] = useState(initial);
  const stats = skillSummary(rows);
  const active = stats.find((s) => s.key === choice) ?? stats[0];
  if (!active)
    return <p className="hint">Individual scores appear after an answer is evaluated against a rubric.</p>;
  const key = active.key;
  const scored = skillRows(rows, key);
  const ordered = rows
    .filter((r) => Number.isFinite(r.item.scores[key]))
    .sort((a, b) => Date.parse(a.session.created_at) - Date.parse(b.session.created_at) || a.index - b.index);
  const low = scored[0].item.scores[key],
    high = scored[scored.length - 1].item.scores[key];
  return (
    <div className="explore-split">
      <div className="skill-picker">
        <p className="ri-eyebrow">Skill averages · out of 10</p>
        {stats.map((s) => (
          <button key={s.key} onClick={() => select(s.key)} aria-pressed={s.key === key}>
            <span>{label(s.key)}</span>
            <b>{s.mean.toFixed(1)}</b>
            <span className="meter">
              <i style={{ width: s.mean * 10 + "%" }} />
            </span>
          </button>
        ))}
        <p className="hint">Only original answers scored on a skill contribute to its average.</p>
      </div>
      <div className="inspector" key={key}>
        <p className="ri-eyebrow">Skill review</p>
        <h3 className="editorial">
          {label(key)} · {active.mean.toFixed(1)}/10
        </h3>
        <p className="hint">
          {active.count} evaluated {active.count === 1 ? "answer" : "answers"} · oldest to newest
        </p>
        <div className="score-run">
          {ordered.map((r) => (
            <span key={r.id} title={r.item.question}>
              {r.item.scores[key].toFixed(1)}
            </span>
          ))}
        </div>
        <Mission row={scored[0]} skill={key} />
        <h4>Contributing answers</h4>
        {scored.map((r) => (
          <AnswerRecord
            key={r.id}
            row={r}
            skill={key}
            badge={
              low === high
                ? ""
                : r.item.scores[key] === low
                  ? "Lowest"
                  : r.item.scores[key] === high
                    ? "Highest"
                    : ""
            }
          />
        ))}
      </div>
    </div>
  );
}

export function AnswerDNA({ rows }: { rows: Entry[] }) {
  const groups = patterns(rows);
  const [choice, select] = useState("");
  const chosen = groups.find((g) => g.key === choice) ?? groups[0];
  if (!chosen)
    return (
      <div className="inspector dna-empty">
        <Fingerprint size={31} />
        <h3 className="editorial">
          {rows.length < 2 ? "One answer is a starting point." : "No repeated signal yet."}
        </h3>
        <p>
          Answer DNA needs the same observation or a low score on the same skill with feedback in at least two
          original answers. {rows.length} available so far. Retries stay separate.
        </p>
        <Link href="/practice" className="inline-action">
          Practise another question <ArrowRight size={15} />
        </Link>
      </div>
    );
  return (
    <div className="explore-split">
      <div className="dna-picker">
        <p className="ri-eyebrow">Recurring observations</p>
        {groups.map((g) => (
          <button key={g.key} aria-pressed={g.key === chosen.key} onClick={() => select(g.key)}>
            {g.name}
            <b>{g.support.length}</b>
          </button>
        ))}
        <p className="hint">
          We group similar AI observations only with matching excerpts. Low rubric scores with feedback appear
          separately. These describe the answers you gave.
        </p>
      </div>
      <div className="inspector" key={chosen.key}>
        <p className="ri-eyebrow">
          {chosen.support.length} of {rows.length} original answers ·{" "}
          {chosen.key === "brief"
            ? "Length check"
            : chosen.key.startsWith("cue-")
              ? "AI observation"
              : "Rubric pattern"}
        </p>
        <h3 className="editorial">{chosen.name}</h3>
        <p>
          {chosen.description} {chosen.why}
        </p>
        <Mission row={chosen.support[0].row} skill={chosen.support[0].skill} exercise={chosen.exercise} />
        <h4>Questions to practise again</h4>
        {chosen.support.map(({ row, skill }) => (
          <AnswerRecord key={row.id} row={row} skill={skill} expanded />
        ))}
      </div>
    </div>
  );
}

const views = [
  { title: "Progress", icon: Activity },
  { title: "Intelligence map", icon: GitFork },
  { title: "Answer DNA", icon: Fingerprint },
  { title: "Skills", icon: ChartNoAxesColumn },
];
export function Growth() {
  const w = useLearning()!;
  const [tab, setTab] = useState("Progress");
  const view = w.trace ? "Intelligence map" : tab;
  function show(title: string) {
    w.setTrace("");
    setTab(title);
  }
  const [skill, pick] = useState("");
  const { reports, latest, revision, next, focus, profiles } = w;
  const rows = originals(reports);
  const stats = skillSummary(rows);
  const groups = patterns(rows);
  const top = stats.at(-1);
  const bottom = stats[0];
  const avg = latest?.report.overall_score;
  const prior = reports[1]?.report.overall_score;
  const remembered = w.memory && !w.recent.length && !revision;
  const attempt = revision?.original ?? focus;
  const revised = revision && next && revision.result.new_scores?.[next.key] != null && w.done;
  const score =
    next && !remembered ? (revised ? revision?.result.new_scores : attempt?.scores)?.[next.key] : null;
  const obs =
    next && attempt && !remembered
      ? revised
        ? revision?.result.new_evidence?.[next.key]
        : quoteFor(attempt, next.key)
      : null;
  const changed = revision && goal(revision.original, revision.focusKey);
  const result = changed && revision?.result.new_scores?.[changed.key];
  const empty = !rows.length;
  function explore(key: string) {
    pick(key);
    show("Skills");
  }
  return (
    <>
      {latest || next ? (
        <section className="growth-lead paper-panel">
          <div className="session-stats">
            <p className="ri-eyebrow">Latest interview</p>
            {avg != null ? (
              <>
                <strong>
                  {avg.toFixed(1)}
                  <small> / 10</small>
                </strong>
                <p>
                  {latest.report.total_questions} evaluated{" "}
                  {latest.report.total_questions === 1 ? "answer" : "answers"}
                  {prior != null ? " · " + signed(avg - prior) + " vs previous" : ""}
                </p>
                <Trend reports={reports} />
                <a
                  href="#latest"
                  className="inline-action"
                  onClick={() => document.querySelector("#latest details")?.setAttribute("open", "")}
                >
                  View report <ArrowRight size={15} />
                </a>
              </>
            ) : (
              <p>Start an interview for a fresh score.</p>
            )}
          </div>
          <div className="mission-lead">
            <p className="ri-eyebrow">
              <Target size={16} />{" "}
              {next
                ? "Next mission · " + label(next.key) + " · about " + mission(next.key).time
                : "Next interview"}
            </p>
            <h2 className="editorial">{next ? mission(next.key).title : "Try a different example"}</h2>
            <p>
              {next
                ? mission(next.key).exercise
                : "Build a new baseline with questions based on your profile."}
            </p>
            {next && (
              <p className="hint">
                {remembered
                  ? "You saved this focus on this device."
                  : score != null
                    ? (revised
                        ? "A next step from your revision"
                        : revision
                          ? "Your retry focus"
                          : "A low point in your latest interview") +
                      " · " +
                      label(next.key) +
                      " " +
                      score.toFixed(1) +
                      "/10."
                    : "A practice focus from your last review."}
              </p>
            )}
            {obs && (revised ? revision?.answer : attempt?.answer)?.includes(obs.quote) && (
              <blockquote>“{obs.quote}”</blockquote>
            )}
            <div className="mission-actions">
              <Link className="action" href={next ? mission(next.key).href : "/practice"}>
                {next ? "Practise this skill" : "Start practising"}
                <ArrowRight size={16} />
              </Link>
              {revision ? (
                <a className="inline-action" href="#revision">
                  Review revision
                </a>
              ) : focus ? (
                <a href="#retry" className="inline-action">
                  <RotateCcw size={15} />
                  Revisit answer
                </a>
              ) : null}
            </div>
          </div>
        </section>
      ) : (
        <section className="goal-banner paper-panel">
          <div className="space-y-4">
            <p className="ri-eyebrow">First interview</p>
            <h2 className="editorial">Start with a story you know.</h2>
            <p>
              Pick a project, explain one decision and describe its impact. Your first report gives you an
              answer to revise and a skill to practise.
            </p>
            <div className="mission-actions">
              <Link className="action" href="/practice">
                Start practising <ArrowRight size={16} />
              </Link>
              <Link className="inline-action" href="/resume">
                Review my résumé
              </Link>
            </div>
          </div>
          <div className="goal-symbol">
            <PrintLoop />
          </div>
        </section>
      )}
      <section className="growth-lab" id="explore" aria-label="Practice analysis">
        <div className="growth-nav" role="group" aria-label="Explore your practice">
          {views.map(({ title, icon: Icon }) => (
            <button
              key={title}
              aria-controls="analysis-view"
              onClick={() => show(title)}
              aria-pressed={view === title}
            >
              <Icon size={17} />
              {title}
            </button>
          ))}
        </div>
        <div id="analysis-view" className="paper-panel growth-body" key={view}>
          {view === "Progress" ? (
            <>
              {empty ? (
                <div className="first-review">
                  <BookOpen size={24} />
                  <div>
                    <h3>{latest ? "No transcript available" : "What your first report unlocks"}</h3>
                    <p className="hint">
                      Trace an answer to its scores in the map. As you practise, Answer DNA shows which gaps
                      recur.
                    </p>
                  </div>
                  <Link href="/#replay" className="inline-action">
                    Sample replay <ArrowRight size={15} />
                  </Link>
                </div>
              ) : (
                <>
                  <div className="findings">
                    {top && (
                      <button onClick={() => explore(top.key)}>
                        <span className="ri-eyebrow">Highest average</span>
                        <strong>
                          {label(top.key)} · {top.mean.toFixed(1)}
                        </strong>
                        <span className="hint">
                          {top.count} {top.count === 1 ? "answer" : "answers"} · Inspect skill{" "}
                          <ChevronRight size={14} />
                        </span>
                      </button>
                    )}
                    {bottom && bottom.mean !== top?.mean && (
                      <button onClick={() => explore(bottom.key)}>
                        <span className="ri-eyebrow">Lowest average</span>
                        <strong>
                          {label(bottom.key)} · {bottom.mean.toFixed(1)}
                        </strong>
                        <span className="hint">
                          {bottom.count} {bottom.count === 1 ? "answer" : "answers"} · Plan practice{" "}
                          <ChevronRight size={14} />
                        </span>
                      </button>
                    )}
                    <button onClick={() => show("Answer DNA")}>
                      <span className="ri-eyebrow">Answer DNA</span>
                      <strong>{groups[0]?.name ?? "No repeat yet"}</strong>
                      <span className="hint">
                        {groups.length
                          ? groups[0].support.length + " supporting answers"
                          : "Needs two matching observations"}{" "}
                        <ChevronRight size={14} />
                      </span>
                    </button>
                  </div>
                  {revision && (
                    <a href="#revision" className="revision-strip">
                      <RotateCcw size={16} />
                      Latest retry ·{" "}
                      {changed && result != null
                        ? label(changed.key) + " " + changed.score.toFixed(1) + " → " + result.toFixed(1)
                        : "Compare your attempts"}{" "}
                      <ArrowRight size={15} />
                    </a>
                  )}
                  {reports[1] && (
                    <SkillChange
                      first={reports[1].report.transcript ?? []}
                      last={reports[0].report.transcript ?? []}
                    />
                  )}
                </>
              )}
            </>
          ) : empty ? (
            <div className="inspector dna-empty">
              <h3 className="editorial">
                {view === "Intelligence map"
                  ? "Start an Interview Intelligence Map"
                  : "Build your " + view + " view"}
              </h3>
              <p>
                Finish an interview with at least one evaluated answer. Reports without transcripts can’t
                supply individual examples.
              </p>
              <Link href="/practice" className="inline-action">
                Start an interview <ArrowRight size={16} />
              </Link>
            </div>
          ) : view === "Skills" ? (
            <SkillExplorer rows={rows} initial={skill} />
          ) : view === "Answer DNA" ? (
            <AnswerDNA rows={rows} />
          ) : (
            <IntelligenceMap
              key={w.trace}
              initial={w.trace}
              rows={rows}
              profiles={profiles}
              onSkill={explore}
            />
          )}
        </div>
      </section>
    </>
  );
}
