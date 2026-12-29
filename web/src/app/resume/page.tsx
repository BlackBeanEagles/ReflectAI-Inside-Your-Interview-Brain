"use client";

import Retry from "@/components/Retry";
import { useLearning } from "@/lib/learning";
import Link from "next/link";
import { FileSearch, Layers } from "lucide-react";
import { useState } from "react";
import * as api from "@/lib/api";
import { friendlyError, isAbortError, useAbortSignal, usePageTitle, useResultFocus } from "@/lib/hooks";
import { announce } from "@/lib/announce";
import { Alert, Card, PrimaryButton, ScorePanel, SecondaryButton, Spinner, TextArea } from "@/components/ui";
import { ResumePicker } from "@/components/ResumePicker";
import type { CleanedResume, EvaluateResponse } from "@/lib/types";

export default function ResumeAnalysisPage() {
  const workspace = useLearning()!;
  usePageTitle("Resume Analysis — ReflectAI");
  const [method, setMethod] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [cleaned, setCleaned] = useState<CleanedResume | null>(null);
  const missing = cleaned
    ? [
        !cleaned.skills.length && "skills",
        !cleaned.projects.length && "projects",
        !cleaned.experience.length && "experience",
      ].filter(Boolean)
    : [];
  const cleanedRef = useResultFocus<HTMLDivElement>(cleaned !== null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState<string | null>(null);
  const [questionLoading, setQuestionLoading] = useState(false);
  const [answer, setAnswer] = useState("");
  const [evalResult, setEvalResult] = useState<EvaluateResponse | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);

  const nextParseSignal = useAbortSignal();
  const nextQuestionSignal = useAbortSignal();
  const nextEvalSignal = useAbortSignal();

  async function handleParse() {
    setError(null);
    if (!(method === "paste" ? text.trim() : file)) {
      setError("Please paste your resume or upload a PDF first.");
      return;
    }
    const signal = nextParseSignal();
    setLoading(true);
    setCleaned(null);
    setQuestion(null);
    try {
      const result = await api.parseResume(
        {
          text: method === "paste" ? text.trim() : undefined,
          file: method === "upload" ? file! : undefined,
        },
        signal,
      );
      setCleaned(result.cleaned);
      workspace.setProfile(result.cleaned);
      // The counts are the useful part: they are how someone notices the
      // parser missed half their resume.
      const c = result.cleaned;
      announce(
        `Resume parsed: ${c.skills.length} skills, ${c.projects.length} projects, ` +
          `${c.experience.length} experience entries.`,
      );
    } catch (err) {
      if (isAbortError(err)) return;
      setError(friendlyError(err));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  function handleClear() {
    setText("");
    setFile(null);
    workspace.setProfile(null);
    setCleaned(null);
    setQuestion(null);
    setError(null);
  }

  async function handleGenerateQuestion() {
    if (!cleaned) return;
    const signal = nextQuestionSignal();
    setQuestionLoading(true);
    setError(null);
    try {
      const result = await api.nextQuestion(
        {
          role: workspace.role,
          job_description: workspace.jobDescription,
          count: 2,
          skills: cleaned.skills,
          projects: cleaned.projects,
          experience: cleaned.experience,
          used_skills: [],
          current_round: "technical",
          score_history: [],
          difficulty: "medium",
          stress_count: 0,
          max_questions: 10,
        },
        signal,
      );
      if (result.is_error) throw new Error(result.question);
      setQuestion(result.question);
      setAnswer("");
      setEvalResult(null);
    } catch (err) {
      if (isAbortError(err)) return;
      setError(friendlyError(err));
    } finally {
      if (!signal.aborted) setQuestionLoading(false);
    }
  }

  async function handleEvaluate() {
    if (!question || !answer.trim()) return;
    const signal = nextEvalSignal();
    setEvalLoading(true);
    setError(null);
    try {
      const result = await api.evaluateAnswer(
        { question, answer: answer.trim(), answer_type: "technical" },
        signal,
      );
      if (result.error) throw new Error(result.feedback.weakness);
      setEvalResult(result);
    } catch (err) {
      if (isAbortError(err)) return;
      setError(friendlyError(err));
    } finally {
      if (!signal.aborted) setEvalLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="ri-eyebrow mb-2">Preparation</p>
        <h1 className="ri-display">Résumé profile</h1>
        <p className="ri-prose mt-3 text-ri-text-mute text-sm">
          Review what the interviewer can extract. If anything is missing, add headings for skills, projects
          and experience.
        </p>
      </div>

      <div className="document-layout">
        <Card>
          <h2 className="signal-title mb-5">
            <Layers />
            Source document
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
          <div className="flex gap-3 mt-4">
            <PrimaryButton onClick={handleParse} disabled={loading}>
              {loading ? "Parsing…" : "Review résumé"}
            </PrimaryButton>
            <SecondaryButton onClick={handleClear}>Clear</SecondaryButton>
          </div>
        </Card>

        {!cleaned && (
          <div className="document-wait paper-panel">
            <FileSearch size={36} strokeWidth={1.4} />
            {loading ? (
              <Spinner label="Parsing resume…" />
            ) : (
              <>
                <h2 className="ri-title">What the interviewer sees</h2>
                <p className="hint">
                  Review your résumé to check the extracted skills, projects and experience before you
                  practise.
                </p>
              </>
            )}
          </div>
        )}

        {cleaned && (
          <Card className="ri-enter" ref={cleanedRef} tabIndex={-1} aria-label="Extracted resume data">
            <h2 className="ri-eyebrow mb-3">What the interviewer will read</h2>
            {!cleaned.skills.length && !cleaned.projects.length && !cleaned.experience.length && (
              <Alert kind="info">
                No sections recognised. Paste selectable text with section headings, especially for scanned
                PDFs.
              </Alert>
            )}
            <div className="profile-audit">
              <h3>Before you practise</h3>
              <p>
                {missing.length
                  ? "No entries detected for " +
                    missing.join(", ") +
                    ". Check the headings, edit the source and review again."
                  : "Check names, responsibilities and dates. Correct the source and review again if anything is missing."}
              </p>
              <p>
                These are the sections available to the interviewer. Use this same résumé when you start
                practice.
              </p>
            </div>
            <div className="document-sections text-sm">
              <div>
                <p className="font-semibold text-ri-text-mute mb-1">Skills ({cleaned.skills.length})</p>
                <div className="flex flex-wrap gap-1.5">
                  {cleaned.skills.map((s, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-full bg-ri-chip-bg text-ri-chip-fg text-xs font-medium"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-semibold text-ri-text-mute mb-1">Projects ({cleaned.projects.length})</p>
                <ul className="space-y-1">
                  {cleaned.projects.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-ri-text-mute mb-1">
                  Experience ({cleaned.experience.length})
                </p>
                <ul className="space-y-1">
                  {cleaned.experience.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-ri-border flex flex-wrap gap-4">
              <Link className="inline-action" href="/practice">
                Set up an interview →
              </Link>
              <Link className="quiet-action" href="/ats">
                Match a job posting
              </Link>
              <PrimaryButton onClick={handleGenerateQuestion} disabled={questionLoading}>
                {questionLoading ? "Writing a question…" : "Try a question from this"}
              </PrimaryButton>
            </div>
          </Card>
        )}
      </div>
      {question && (
        <Card className="ri-enter">
          <div className="p-4 rounded-lg border-l-4 border-ri-tech bg-ri-surface-alt text-base">
            {question}
          </div>
          <div className="mt-4">
            <TextArea
              label="Your Answer"
              value={answer}
              onChange={(v) => {
                if (!evalLoading) {
                  setAnswer(v);
                  setEvalResult(null);
                }
              }}
              rows={5}
              placeholder="Type your answer here…"
            />
          </div>
          <div className="mt-4">
            <PrimaryButton onClick={handleEvaluate} disabled={evalLoading || !answer.trim()}>
              {evalLoading ? "Evaluating…" : "Evaluate Answer"}
            </PrimaryButton>
          </div>
          {evalResult && (
            <div className="mt-5 border-t border-ri-border pt-4 space-y-3">
              <div className="flex gap-3 flex-wrap">
                <ScorePanel label="Score" score={evalResult.final_score} />
              </div>
              <p className="text-sm">
                <b>Strength:</b> {evalResult.feedback.strength}
              </p>
              <p className="text-sm">
                <b>Weakness:</b> {evalResult.feedback.weakness}
              </p>
              <p className="text-sm">
                <b>Improvement:</b> {evalResult.feedback.improvement}
              </p>
              <Retry
                id={"drill-" + question + answer}
                item={{ ...evalResult, question, answer, round: "technical" }}
              />
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
