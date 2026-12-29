"use client";
import Link from "next/link";
import { History, Activity, ArrowUpRight, ChartNoAxesCombined, FileCheck2 } from "lucide-react";
import { Panel, ReadinessRing } from "./Studio";
import { practiceStats, label, signed } from "@/lib/rubric";
import type { TranscriptItem, UserReportItem, ATSScoreResponse, CleanedResume } from "@/lib/types";

export function SkillBars({ items }: { items: TranscriptItem[] }) {
  const rows = practiceStats(items);
  if (!rows.length) return null;
  return (
    <div className="skill-columns">
      {rows.map(({ key, count, mean }) => (
        <div key={key}>
          <div className="flex items-center justify-between text-sm gap-2">
            <span>
              {label(key)}{" "}
              <small className="text-ri-text-mute">
                · {count} {count === 1 ? "answer" : "answers"}
              </small>
            </span>
            <b>{mean.toFixed(1)}</b>
          </div>
          <div className="meter">
            <i style={{ width: mean * 10 + "%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}
export function SkillChange({ first, last }: { first: TranscriptItem[]; last: TranscriptItem[] }) {
  const prior = new Map(practiceStats(first).map(({ key, mean }) => [key, mean]));
  const shared = practiceStats(last).filter(({ key }) => prior.has(key));
  if (!shared.length) return null;
  return (
    <div className="skill-change">
      <h3 className="ri-title text-sm">Last two interviews</h3>
      <p className="hint">
        Only skills scored in both sessions appear here. Questions and AI scoring can vary.
      </p>
      <ul>
        {shared.map(({ key, mean }) => {
          const before = prior.get(key)!;
          const delta = Number((mean - before).toFixed(1));
          return (
            <li key={key}>
              <span>{label(key)}</span>{" "}
              <span>
                {before.toFixed(1)} → {mean.toFixed(1)}
              </span>
              <b data-change={Math.sign(delta)}>{delta === 0 ? "No change" : signed(delta)}</b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
export function Trend({ reports }: { reports: UserReportItem[] }) {
  const scores = reports
    .slice(0, 10)
    .map((r) => r.report.overall_score)
    .reverse();
  if (scores.length < 2) return null;
  const points = scores.map((n, i) => [4 + (i * 222) / (scores.length - 1), 66 - n * 6]);
  return (
    <div className="practice-chart">
      <svg
        role="img"
        aria-label={"Session averages in order, out of ten: " + scores.join(", ")}
        viewBox="0 0 230 72"
      >
        {[6, 36, 66].map((y) => (
          <path d={"M4 " + y + "h222"} stroke="var(--ri-border)" strokeDasharray="2 3" key={y} />
        ))}
        <polyline
          fill="none"
          points={points.join(" ")}
          stroke="var(--ri-accent)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {points.map(([x, y], i) => (
          <circle
            cx={x}
            cy={y}
            r="3"
            fill="var(--ri-surface)"
            stroke="var(--ri-accent)"
            strokeWidth="2"
            key={i}
          >
            <title>
              Session {i + 1} · {scores[i]}/10
            </title>
          </circle>
        ))}
      </svg>
      <small>Last {scores.length} interviews · oldest to newest</small>
    </div>
  );
}
export function PracticeSignals({
  reports,
  match,
  profile,
}: {
  reports: UserReportItem[];
  match: ATSScoreResponse | null;
  profile: CleanedResume | null;
}) {
  const latest = reports[0]?.report;
  const previous = reports[1]?.report;
  const items = reports.flatMap((r) => r.report.transcript ?? []);
  return (
    <div className="signals ri-stagger">
      <Panel className="signal">
        <h2>
          <Activity />
          Interview average
        </h2>
        {latest ? (
          <>
            <div className="ring-row">
              <ReadinessRing score={latest.overall_score} />
              <p className="hint">
                Latest interview average across {latest.total_questions} original{" "}
                {latest.total_questions === 1 ? "answer" : "answers"}.{" "}
                {previous && (
                  <b className="block text-ri-accent mt-1">
                    {signed(latest.overall_score - previous.overall_score)} vs previous
                  </b>
                )}
              </p>
            </div>
            <Trend reports={reports} />
          </>
        ) : (
          <>
            <p className="signal-empty">No interview yet</p>
            <p className="hint">
              Your first report sets a baseline. Each interview adds a new point to your trend.
            </p>
          </>
        )}
        <Link href={latest ? "#latest" : "/practice"} className="inline-action">
          {latest ? "Latest report" : "Start an interview"}
          <ArrowUpRight size={15} />
        </Link>
      </Panel>
      <Panel className="signal">
        <h2>
          <FileCheck2 />
          Résumé readiness
        </h2>
        {match ? (
          <div className="ring-row">
            <ReadinessRing score={match.overall_score} max={100} title="ATS score" />
            <div>
              <b>{match.rating}</b>
              <p className="hint">
                {match.has_job_description
                  ? match.matched_keywords.length +
                    " terms found · " +
                    match.missing_keywords.length +
                    " missing"
                  : "General résumé check"}
              </p>
            </div>
          </div>
        ) : (
          <>
            <p className="signal-empty">
              {profile ? profile.skills.length + " skills extracted" : "Check your profile"}
            </p>
            <p className="hint">
              {profile
                ? profile.projects.length + " projects available. Compare your résumé with a posting."
                : "Review the skills, experience and projects the interviewer can use."}
            </p>
          </>
        )}
        <Link className="inline-action" href={match || profile ? "/ats" : "/resume"}>
          {match || profile ? "Open job match" : "Review résumé"}
          <ArrowUpRight size={15} />
        </Link>
      </Panel>
      <Panel className="signal">
        <h2>
          <History />
          Recent sessions
        </h2>
        {latest ? (
          <ol className="recent">
            {reports.slice(0, 3).map(({ session_id, created_at, report }) => (
              <li key={session_id}>
                <div>
                  <b>
                    {new Date(created_at).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </b>
                  <small>
                    {report.total_questions} {report.total_questions === 1 ? "answer" : "answers"}
                  </small>
                </div>
                <strong>
                  {report.overall_score.toFixed(1)}
                  <small>/10</small>
                </strong>
              </li>
            ))}
          </ol>
        ) : (
          <>
            <p className="signal-empty">Replay your work</p>
            <p className="hint">
              Completed interviews appear here. Try the sample comparison to see what a retry looks like.
            </p>
          </>
        )}
        <Link className="inline-action" href={latest ? "/history" : "/#replay"}>
          {latest ? "All reports" : "Explore sample replay"}
          <ArrowUpRight size={15} />
        </Link>
      </Panel>
      {items.some((item) => Object.keys(item.scores).length > 0) && (
        <Panel className="signal all-skills">
          <h2>
            <ChartNoAxesCombined />
            Skill performance
          </h2>
          <p className="hint">Mean score out of 10 across available transcripts, excluding retries.</p>
          <SkillBars items={items} />
          {previous && latest && (
            <SkillChange first={previous.transcript ?? []} last={latest.transcript ?? []} />
          )}
        </Panel>
      )}
    </div>
  );
}
