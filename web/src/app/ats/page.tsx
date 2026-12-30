"use client";

import { useLearning } from "@/lib/learning";
import Link from "next/link";
import { ReadinessRing } from "@/components/Studio";
import { FileText, ScanSearch } from "lucide-react";
import { useState } from "react";
import * as api from "@/lib/api";
import { friendlyError, isAbortError, useAbortSignal, usePageTitle, useResultFocus } from "@/lib/hooks";
import { announce } from "@/lib/announce";
import { Alert, Card, PrimaryButton, TextArea } from "@/components/ui";
import { scoreColor } from "@/components/ui";
import { ResumePicker } from "@/components/ResumePicker";
import ScreenerView from "@/components/ScreenerView";
import type { ATSScoreResponse } from "@/lib/types";

export default function AtsScorePage() {
  const workspace = useLearning()!;
  usePageTitle("ATS Score — ReflectAI");
  const { jobDescription, setJobDescription } = workspace;
  const [method, setMethod] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [wantRecruiterTake, setWantRecruiterTake] = useState(false);
  const [result, setResult] = useState<ATSScoreResponse | null>(null);
  // The text exactly as it was scored. Highlighting the live textarea
  // instead would mark edits made after scoring against results that were
  // never computed for them.
  const [scoredText, setScoredText] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ posting: string; document: File | string | null }>();
  const stale =
    result &&
    (checked?.posting !== jobDescription.trim() ||
      checked?.document !== (method === "paste" ? text.trim() : file));
  const resultRef = useResultFocus<HTMLDivElement>(result !== null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextCheckSignal = useAbortSignal();

  const hasJobDescription = jobDescription.trim().length > 0;

  async function handleCheck() {
    setError(null);
    // Job description is optional -- see services/ats_scorer.py. Only the
    // resume is actually required to check anything.
    if (!(method === "paste" ? text.trim() : file)) {
      setError("Please add your resume (paste or upload) before checking your score.");
      return;
    }
    const signal = nextCheckSignal();
    setLoading(true);
    setResult(null);
    try {
      const res = await api.scoreAts(
        {
          jobDescription: hasJobDescription ? jobDescription.trim() : undefined,
          text: method === "paste" ? text.trim() : undefined,
          file: method === "upload" ? file! : undefined,
          // Recruiter's take compares the resume against the job description --
          // nothing to compare without one, so it's ignored server-side either
          // way, but skip sending it too so the button label doesn't lie.
          includeRecruiterTake: wantRecruiterTake && hasJobDescription,
        },
        signal,
      );
      setChecked({ posting: jobDescription.trim(), document: method === "paste" ? text.trim() : file });
      setResult(res);
      workspace.setMatch(res);
      setScoredText(method === "paste" ? text.trim() : null);
      // A number and a rating is the whole headline; the breakdown below
      // is for reading, not for hearing read out.
      announce(`ATS score ready: ${res.overall_score.toFixed(0)} out of 100, rated ${res.rating}.`);
    } catch (err) {
      // Superseded by a re-click while this was still in flight -- the
      // newer call already owns loading/result state, so this stale one
      // must not touch either.
      if (isAbortError(err)) return;
      setError(friendlyError(err));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="ri-eyebrow mb-2">Preparation</p>
        <h1 className="ri-display">Job match</h1>
        <p className="ri-prose mt-3 text-ri-text-mute text-sm">
          Compare your résumé with a posting or check its structure alone. Seven weighted checks give a
          repeatable score. Employers may use different rules.
        </p>
      </div>

      <div className="document-layout ats-layout">
        <Card>
          <h2 className="signal-title mb-5">
            <FileText />
            Application materials
          </h2>
          {error && (
            <div className="mb-4">
              <Alert kind="error">{error}</Alert>
            </div>
          )}
          <ResumePicker
            method={method}
            onMethodChange={setMethod}
            text={text}
            onTextChange={setText}
            file={file}
            onFileChange={setFile}
            label="Your resume"
          />
          <div className="mt-5">
            <TextArea
              label="Job description (optional)"
              value={jobDescription}
              onChange={setJobDescription}
              placeholder="Paste a job posting to also score keyword match against it — the more complete it is, the more accurate the match. Leave blank for a general resume-readiness check."
              rows={7}
            />
          </div>
          <label className={`flex items-start gap-2 mt-4 text-sm ${hasJobDescription ? "" : "opacity-50"}`}>
            <input
              type="checkbox"
              checked={wantRecruiterTake}
              disabled={!hasJobDescription}
              onChange={(e) => setWantRecruiterTake(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Also get a recruiter&apos;s first impression (AI-generated, ~10-20s extra — subjective, not part
              of the score above){!hasJobDescription && " — needs a job description to compare against"}
            </span>
          </label>
          <div className="mt-5">
            <PrimaryButton onClick={handleCheck} disabled={loading} className="w-full">
              {loading
                ? wantRecruiterTake && hasJobDescription
                  ? "Scoring resume + asking for a recruiter's first read…"
                  : hasJobDescription
                    ? "Scoring resume against job description…"
                    : "Scoring resume…"
                : "Check ATS Score"}
            </PrimaryButton>
          </div>
        </Card>

        {!result && (
          <div className="document-wait paper-panel">
            <ScanSearch size={36} strokeWidth={1.4} />
            <h2 className="ri-title">{loading ? "Checking your résumé…" : "Your match report"}</h2>
            <p className="hint">
              Compare the wording of your résumé with a job description. Review the checks behind each score
              and find projects to discuss.
            </p>
          </div>
        )}
        {result && (
          <Card className="ri-enter" ref={resultRef} tabIndex={-1} aria-label="ATS score result">
            <div className="flex flex-wrap items-center gap-5 mb-6 pb-5 border-b border-ri-border">
              <ReadinessRing title="ATS score" max={100} score={result.overall_score} />
              <div>
                <p className="ri-eyebrow">Résumé match · weighted checks</p>
                <h2 className="ri-title text-xl mt-1">{result.rating}</h2>
                {result.has_job_description && (
                  <p className="hint mt-2">
                    <span className="text-ri-good-fg">{result.matched_keywords.length} terms found</span> ·{" "}
                    {result.missing_keywords.length} to review
                  </p>
                )}
              </div>
            </div>
            {stale ? (
              <div className="match-action" role="status">
                <p>Your materials changed. These results describe the previous version.</p>
                <PrimaryButton disabled={loading} onClick={handleCheck}>
                  Check again
                </PrimaryButton>
              </div>
            ) : (
              result.has_job_description && (
                <div className="match-action">
                  <div>
                    <p className="ri-eyebrow">Interview preparation</p>
                    <p>Use this résumé and posting to practise explaining your experience.</p>
                  </div>
                  <Link className="action" href="/practice?from=match">
                    Practise for this job →
                  </Link>
                </div>
              )
            )}
            {!result.has_job_description && (
              <div className="mb-5">
                <Alert kind="info">
                  This is a general resume-readiness check. Add a job description above and check again to
                  also score keyword match against that specific posting (worth up to 40% of a full score) and
                  get a recruiter&apos;s first read.
                </Alert>
              </div>
            )}

            <h3 className="ri-title mb-4">Category breakdown</h3>
            <div className="space-y-3 mb-5">
              {result.categories.map((cat) => (
                <div key={cat.key} className="flex items-center gap-3 text-sm">
                  <span className="category-label shrink-0">
                    {cat.label} ({cat.weight}%)
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-ri-track overflow-hidden">
                    <div
                      className="animated-check h-full rounded-full"
                      style={{
                        width: `${cat.score}%`,
                        background: cat.score >= 80 ? "var(--ri-good-line)" : "var(--ri-accent)",
                      }}
                    />
                  </div>
                  <span className="w-8 text-right font-semibold">{cat.score.toFixed(0)}</span>
                </div>
              ))}
            </div>
            <details className="mb-5 text-sm">
              <summary className="font-medium text-ri-accent">How scoring works</summary>
              <p className="hint mt-2">{result.methodology}</p>
              {result.categories
                .filter((cat) => cat.checks?.length)
                .map((cat) => (
                  <div key={cat.key} className="mt-3">
                    <b>{cat.label}</b>
                    {cat.checks.map((c, i) => (
                      <p key={i} className="hint">
                        {c.passed ? "Pass" : "Review"} · {c.name} · {c.detail}
                      </p>
                    ))}
                  </div>
                ))}
            </details>
            {result.has_job_description && <ProjectEvidence result={result} />}

            {result.recruiter_take && (
              <div className="mb-6">
                <p className="ri-eyebrow mb-1">Recruiter&apos;s first read</p>
                <p className="mb-2 text-xs text-ri-text-mute">
                  AI-generated and subjective — not part of the score above.
                </p>
                <p
                  className="ri-ruled ri-ruled-margin py-1 pr-2 text-sm text-ri-text"
                  style={{ "--ri-margin-color": "var(--ri-accent)" } as React.CSSProperties}
                >
                  {result.recruiter_take}
                </p>
              </div>
            )}

            <details className="mb-5 text-sm">
              <summary className="font-medium mb-3">Section ratings · out of 10</summary>
              <div className="flex gap-3 flex-wrap mb-5">
                {result.section_ranking.map((sec) => (
                  <div
                    key={sec.section}
                    className="flex-1 min-w-[100px] bg-ri-surface-alt border border-ri-border rounded-xl p-3 text-center"
                  >
                    <div className="text-xl font-bold" style={{ color: scoreColor(sec.score) }}>
                      {sec.score.toFixed(1)}
                    </div>
                    <div className="text-xs text-ri-text-mute font-semibold uppercase tracking-wide mt-1">
                      {sec.section}
                    </div>
                  </div>
                ))}
              </div>
            </details>
            {/* Keyword match, shown on the document instead of as a list of
              percentage bars -- see ScreenerView. Those bars also carried a
              dead {kw.matched ? "" : ""} left from removed emoji, which put
              a stray space in front of every keyword. */}
            {result.has_job_description &&
              result.matched_keywords.length + result.missing_keywords.length > 0 && (
                <div className="mb-6">
                  <ScreenerView
                    text={scoredText}
                    matched={result.matched_keywords}
                    missing={result.missing_keywords}
                  />
                </div>
              )}

            {result.improvement_plan.length > 0 && (
              <div>
                <h3 className="font-bold text-sm mb-1">What to improve first</h3>
                <p className="text-xs text-ri-text-mute mb-3">
                  Estimated gains use the weight of each check. Add details only when you can support them.
                </p>
                <ul className="space-y-2">
                  {result.improvement_plan.map((item, i) => {
                    const style =
                      item.priority === "high"
                        ? "bg-ri-warn-bg border-ri-warn-line"
                        : item.priority === "medium"
                          ? "bg-ri-info-bg border-ri-info-line"
                          : "bg-ri-good-bg border-ri-good-line";
                    return (
                      <li key={i} className={`text-sm px-3 py-2 rounded-lg border ${style}`}>
                        <b>
                          +{item.estimated_gain.toFixed(1)} pts [{item.category}]
                        </b>{" "}
                        — {item.action}
                        <div className="text-xs opacity-80 mt-0.5">
                          {item.reason} · Effort: {item.effort}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {!stale && (
              <div className="mt-6 space-y-3 border-t border-ri-border pt-5">
                <h3 className="ri-title">From résumé to interview</h3>
                {result.matched_keywords.slice(0, 3).map((k) => (
                  <details className="requirement" key={k.keyword}>
                    <summary>{k.label || k.keyword} · prepare two answers</summary>
                    <p>
                      <b>Technical</b> · Where would you use {k.label || k.keyword}, and which alternative
                      would you rule out?
                    </p>
                    <p>
                      <b>Behavioural</b> · Describe a time you explained a decision involving{" "}
                      {k.label || k.keyword} to a teammate. What did you do?
                    </p>
                    <p className="hint">
                      Practice prompts based on a matched term. Use a project you can verify.
                    </p>
                    <Link href="/practice?focus=depth" className="inline-action">
                      Practise technical reasoning →
                    </Link>
                  </details>
                ))}
                {result.missing_keywords.length > 0 && (
                  <p className="hint">
                    Check your experience with{" "}
                    {result.missing_keywords
                      .slice(0, 3)
                      .map((k) => k.label || k.keyword)
                      .join(", ")}
                    . A missing term may reflect different wording. If it is new to you, practise explaining a
                    related skill and how you would close the gap. Only add skills you can support.
                  </p>
                )}
                <Link href="/predict" className="inline-action">
                  Prepare questions for this role →
                </Link>
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}

function ProjectEvidence({ result }: { result: ATSScoreResponse }) {
  const evidence = (result.projects ?? [])
    .map((project) => ({
      project,
      terms: result.matched_keywords.filter((k) =>
        k.found_as?.some(
          (term) =>
            term.length > 1 &&
            (" " + project.toLowerCase().replace(/[^a-z0-9+#]+/g, " ") + " ").includes(
              " " + term.toLowerCase().replace(/[^a-z0-9+#]+/g, " ") + " ",
            ),
        ),
      ),
    }))
    .filter((x) => x.terms.length > 0);
  if (!evidence.length) return null;
  return (
    <section className="coaching mb-5 space-y-3">
      <h3 className="ri-eyebrow">Project evidence · terms in your résumé</h3>
      {evidence.map(({ project, terms }, i) => (
        <div key={i} className="space-y-2">
          <p className="text-sm">{project}</p>
          <div className="flex flex-wrap gap-2">
            {terms.map((t) => (
              <span className="bg-ri-surface px-2 py-1 rounded text-xs" key={t.keyword}>
                {t.label || t.keyword}
              </span>
            ))}
          </div>
        </div>
      ))}
      <p className="hint">
        Practise one decision from this project. What did you own, what alternative did you weigh and what
        happened?
      </p>
    </section>
  );
}
