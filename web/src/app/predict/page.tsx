"use client";

import { useLearning } from "@/lib/learning";
import Link from "next/link";
import { useState } from "react";
import * as api from "@/lib/api";
import { friendlyError, isAbortError, useAbortSignal, usePageTitle, useResultFocus } from "@/lib/hooks";
import { announce } from "@/lib/announce";
import { Alert, Card, PrimaryButton, TextArea, TextField } from "@/components/ui";
import PrepChecklist from "@/components/PrepChecklist";
import { ResumePicker } from "@/components/ResumePicker";
import type { PredictedQuestionItem } from "@/lib/types";

export default function PredictedQuestionsPage() {
  const workspace = useLearning()!;
  usePageTitle("Predicted Questions — ReflectAI");
  const { role, setRole } = workspace;
  const { jobDescription, setJobDescription } = workspace;
  const [method, setMethod] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(10);
  const [questions, setQuestions] = useState<PredictedQuestionItem[] | null>(null);
  const [requested, setRequested] = useState(10);
  const resultRef = useResultFocus<HTMLDivElement>(questions !== null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextPredictSignal = useAbortSignal();

  async function handlePredict() {
    setError(null);
    const hasResume = method === "paste" ? text.trim() : file;
    if (!hasResume && !role.trim() && !jobDescription.trim()) {
      setError("Add at least a resume, a target role, or a job description.");
      return;
    }
    const signal = nextPredictSignal();
    setLoading(true);
    setQuestions(null);
    try {
      const result = await api.predictQuestions(
        {
          text: method === "paste" ? text.trim() || undefined : undefined,
          file: method === "upload" ? file || undefined : undefined,
          role: role.trim() || undefined,
          jobDescription: jobDescription.trim() || undefined,
          count,
        },
        signal,
      );
      if (result.error) {
        setError(result.message || "Could not generate questions right now.");
      } else {
        setQuestions(result.questions);
        setRequested(result.requested || count);
        const n = result.questions.length;
        announce(`${n} ${n === 1 ? "question" : "questions"} generated, grouped by category.`);
      }
    } catch (err) {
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
        <h1 className="ri-display">Practice questions</h1>
        <p className="ri-prose mt-3 text-ri-text-mute text-sm">
          Generate a study list based on a role, posting or résumé. These are AI suggestions. An employer’s
          actual questions may differ.
        </p>
      </div>

      <Card>
        {error && (
          <div className="mb-4">
            <Alert kind="error">{error}</Alert>
          </div>
        )}
        <div className="prep-grid">
          <div className="space-y-4">
            <TextField
              label="Target role (optional)"
              value={role}
              onChange={setRole}
              placeholder="e.g. Backend Engineer, Data Analyst, DevOps Engineer"
            />
            <TextArea
              label="Job description (optional)"
              value={jobDescription}
              onChange={setJobDescription}
              placeholder="Paste a job posting to bias questions toward what this specific role needs."
              rows={4}
            />
          </div>
          <div>
            <ResumePicker
              method={method}
              onMethodChange={setMethod}
              text={text}
              onTextChange={setText}
              file={file}
              onFileChange={setFile}
              label="Resume"
              optional
            />
          </div>
          <label className="block">
            <span className="block text-sm font-medium mb-1.5">How many questions? ({count})</span>
            <input
              type="range"
              min={5}
              max={20}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full accent-[var(--ri-accent)]"
            />
          </label>
          <PrimaryButton onClick={handlePredict} disabled={loading} className="w-full">
            {loading ? "Generating likely interview questions…" : "Predict Questions"}
          </PrimaryButton>
        </div>
      </Card>

      {questions && (
        <Link href="/practice" className="inline-action">
          Practise this role in an interview →
        </Link>
      )}
      {questions && (
        <Card className="ri-enter" ref={resultRef} tabIndex={-1} aria-label="Predicted questions">
          <p className="text-sm text-ri-text-mute mb-4">
            {questions.length === 1 ? "1 question" : `${questions.length} questions`} generated, grouped by
            category.
            {questions.length < requested && (
              <>
                {" "}
                You asked for {requested}; near-duplicates were merged. Generating again usually produces a
                different set.
              </>
            )}
          </p>
          <PrepChecklist questions={questions} />
        </Card>
      )}
    </div>
  );
}
