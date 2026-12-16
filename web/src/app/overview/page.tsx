"use client";

import Link from "next/link";
import {
  ArrowRight,
  FileText,
  ListChecks,
  MessagesSquare,
  ChevronRight,
  History,
  Target,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useLearning } from "@/lib/learning";
import { usePageTitle } from "@/lib/hooks";
import { practiceStats, label, goal, signed } from "@/lib/rubric";
import { Alert, Card, Spinner } from "@/components/ui";
import ReportView from "@/components/ReportView";
import Retry, { Comparison } from "@/components/Retry";

export default function Overview() {
  usePageTitle("Overview — ReflectAI");
  const { user, loading } = useAuth();
  const w = useLearning()!;
  const { reports, latest, focus, next, revision, profile, match } = w;
  const stats = practiceStats(reports.flatMap((r) => r.report.transcript ?? []));
  const previous = reports[1]?.report.overall_score;
  const first = user?.name?.trim().split(/\s+/)[0];
  const focusIndex = latest?.report.transcript?.indexOf(focus!) ?? -1;
  const g = revision && goal(revision.original);
  const value = g && revision && revision.result.new_scores?.[g.key];
  if (loading || w.pending) return <Spinner label="Opening your workspace…" />;
  return (
    <div className="space-y-7">
      <div>
        <p className="ri-eyebrow mb-2">Overview</p>
        <h1 className="ri-display">
          {first ? "Welcome, " + first : latest ? "Your practice so far" : "Your practice space"}
        </h1>
      </div>
      {w.unavailable && (
        <Alert kind="error">Saved history is unavailable. You can still practise here.</Alert>
      )}
      <section className="coaching space-y-4">
        <p className="ri-eyebrow flex items-center gap-2">
          <Target size={16} />
          {next ? "Your practice goal" : "First session"}
        </p>
        <h2 className="editorial text-3xl">
          {next ? "Practise " + label(next.key).toLowerCase() : "Start with a story you know."}
        </h2>
        {next ? (
          <>
            <p>{next.tip}</p>
            <p className="hint">
              The target comes from a low rubric score in your practice. The next interviewer will use this
              focus unless you turn it off.
            </p>
          </>
        ) : (
          <p className="max-w-xl text-sm leading-relaxed">
            Choose a project, describe a decision you made and explain the outcome. Your first report will
            show which part of your answer to work on.
          </p>
        )}
        <div className="flex gap-3 flex-wrap">
          <Link href="/practice" className="action">
            {next ? "Practise this skill" : "Start practising"}
            <ArrowRight size={16} />
          </Link>
          {!latest && (
            <Link href="/resume" className="quiet-action">
              Review my résumé
            </Link>
          )}
        </div>
      </section>
      {w.memory && (
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <p className="hint">
            Remembered on this device · {label(w.memory.key)} {w.memory.before} → {w.memory.after} · Next
            focus · {label(w.memory.next)}
          </p>
          <button onClick={w.forget} className="inline-action">
            Forget goal
          </button>
        </div>
      )}
      {revision && (
        <Card>
          <p className="ri-eyebrow mb-2">Latest revision · this visit</p>
          <h2 className="ri-title mb-4">
            {g && value != null
              ? label(g.key) +
                " · " +
                g.score +
                " → " +
                value +
                (w.done ? " · Goal reached" : " · Keep practising")
              : "Attempt comparison"}
          </h2>
          <p className="mb-4 text-sm">{revision.original.question}</p>
          <Comparison revision={revision} />
          {value != null && next && (
            <div className="mt-5 border-t border-ri-border pt-4">
              <button className="inline-action" onClick={w.remember}>
                Remember this goal on this device
              </button>
              <p className="hint">
                Save only the skill names and scores in this browser for your next visit. Anyone using this
                browser profile may see them.
              </p>
              {w.memoryError && (
                <Alert kind="error">
                  Browser storage is unavailable. The goal will stay active during this visit.
                </Alert>
              )}
            </div>
          )}
        </Card>
      )}
      {w.revisions.length > (revision ? 1 : 0) && (
        <details>
          <summary className="font-medium text-sm">
            Previous comparisons this visit ({w.revisions.length - (revision ? 1 : 0)})
          </summary>
          {w.revisions.slice(revision ? 1 : 0).map((attempt, index) => (
            <details key={attempt.id + index} className="my-3 border-t border-ri-border pt-3">
              <summary className="text-sm mb-3">
                {attempt.original.question} · {attempt.original.final_score} → {attempt.result.new_score}
              </summary>
              <Comparison revision={attempt} />
            </details>
          ))}
        </details>
      )}
      {latest && (
        <Card>
          <div className="flex items-center gap-4 flex-wrap justify-between">
            <div>
              <p className="ri-eyebrow">Latest interview</p>
              <h2 className="editorial text-3xl my-2">{latest.report.overall_score.toFixed(1)} / 10</h2>
              <p className="hint">
                {latest.report.total_questions} evaluated · average of original answers{" "}
                {previous != null &&
                  " · " + signed(latest.report.overall_score - previous) + " vs previous session"}
              </p>
            </div>
            <Link href="/history" className="inline-action">
              All reports <History size={16} />
            </Link>
          </div>
          <details className="mt-4">
            <summary className="text-sm font-medium mb-3">Read the interview report</summary>
            <ReportView report={latest.report} sessionId={latest.session_id} />
          </details>
        </Card>
      )}
      {focus && latest && !revision && (
        <Card>
          <p className="ri-eyebrow">Revisit question {focusIndex + 1}</p>
          <h2 className="ri-title text-lg my-3">{focus.question}</h2>
          <blockquote className="pl-4 border-l-2 border-ri-accent text-sm mb-4">{focus.answer}</blockquote>
          <p className="hint mb-3">{focus.feedback.weakness}</p>
          <Retry
            item={focus}
            language={latest.report.language ?? undefined}
            id={latest.session_id + "-" + focusIndex}
          />
        </Card>
      )}
      {stats.length > 0 && (
        <Card>
          <h2 className="ri-title mb-2">
            Skills across {reports.length} {reports.length === 1 ? "interview" : "interviews"}
          </h2>
          <p className="hint mb-4">Average by criterion for available transcripts. Revisions are excluded.</p>
          {stats.map((s) => (
            <div
              key={s.key}
              className="grid grid-cols-[minmax(100px,1fr)_1fr_auto] items-center gap-4 py-2 text-sm"
            >
              <div>
                {label(s.key)}
                <p className="hint">
                  {s.count} {s.count === 1 ? "answer" : "answers"}
                </p>
              </div>
              <div className="bg-ri-track rounded-sm h-2">
                <div className="bg-ri-accent rounded-sm h-full" style={{ width: s.mean * 10 + "%" }} />
              </div>
              <b>{s.mean.toFixed(1)}/10</b>
            </div>
          ))}
        </Card>
      )}
      <section>
        <h2 className="ri-title mb-4 text-lg">Prepare for {w.role || "a role"}</h2>
        <Card flush>
          {[
            {
              icon: FileText,
              url: "/resume",
              title: "Review your résumé",
              body: profile
                ? profile.skills.length +
                  " skills · " +
                  profile.projects.length +
                  " projects from your last review"
                : "Check the skills and projects your interviewer can use.",
            },
            {
              icon: ListChecks,
              url: "/ats",
              title: "Match a job posting",
              body: match
                ? "Last check · " +
                  match.overall_score +
                  "/100 · " +
                  (match.missing_keywords.length + " missing terms")
                : "See which requirements have supporting evidence.",
            },
            {
              icon: MessagesSquare,
              url: "/predict",
              title: "Prepare likely questions",
              body: "Use your role or job description to create a practice list.",
            },
          ].map(({ icon: Icon, title, body, url }) => (
            <Link
              key={url}
              className="flex gap-4 p-5 items-center border-b border-ri-border last:border-0 hover:bg-ri-surface-alt"
              href={url}
            >
              <Icon size={20} className="shrink-0 text-ri-accent" />
              <div>
                <h3 className="text-sm font-semibold mb-1">{title}</h3>
                <p className="hint">{body}</p>
              </div>
              <ChevronRight className="ml-auto shrink-0" size={16} />
            </Link>
          ))}
        </Card>
      </section>
      <p className="hint">
        Practice here lasts until refresh or sign-out.{" "}
        {user
          ? "Use the save option during setup for account history."
          : "Log in before practice to save interview reports when storage is enabled."}
      </p>
    </div>
  );
}
