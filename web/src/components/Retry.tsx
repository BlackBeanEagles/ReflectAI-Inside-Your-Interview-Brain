"use client";
import { useState } from "react";
import { ArrowRight, RotateCcw, Target } from "lucide-react";
import type { Evidence, TranscriptItem } from "@/lib/types";
import { useLearning, type Revision } from "@/lib/learning";
import { compareAnswer } from "@/lib/api";
import { friendlyError, isAbortError, useAbortSignal } from "@/lib/hooks";
import { goal, label, guidance, signed } from "@/lib/rubric";
import { Alert, PrimaryButton, SecondaryButton, TextArea } from "./ui";

function EvidenceNotes({ evidence, answer }: { evidence?: Evidence; answer: string }) {
  const rows = Object.entries(evidence ?? {}).filter(([, e]) => e.quote && answer.includes(e.quote));
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <h4 className="ri-eyebrow">Your words · AI interpretation</h4>
      {rows.map(([key, e]) => (
        <p key={key} className="text-sm border-l-2 border-ri-accent pl-3">
          <b>{label(key)}</b> · “{e.quote}” <span className="text-ri-text-mute">{e.reason}</span>
        </p>
      ))}
    </div>
  );
}
function Changed({ before, after }: { before: string; after: string }) {
  const words = new Set(before.toLowerCase().split(/\s+/));
  return (
    <>
      {after.split(/(\s+)/).map((word, i) =>
        word.trim() && !words.has(word.toLowerCase()) ? (
          <mark key={i} className="evidence">
            {word}
          </mark>
        ) : (
          word
        ),
      )}
    </>
  );
}
export function Comparison({ revision: r }: { revision: Revision }) {
  const { original: it, result, answer } = r;
  const g = goal(it);
  const value = g ? result.new_scores?.[g.key] : null;
  const hit = g && value != null && value >= g.target;
  const movement = g && value != null ? value - g.score : null;
  return (
    <div className="space-y-4 text-sm" role="status">
      <div className="answer-pair">
        <div>
          <p className="ri-eyebrow mb-2">First attempt · {it.final_score.toFixed(1)}/10</p>
          {it.answer}
        </div>
        <div>
          <p className="ri-eyebrow mb-2">Revision · {result.new_score?.toFixed(1)}/10</p>
          <Changed before={it.answer} after={answer} />
        </div>
      </div>
      <p className="hint">
        Highlighted words are new to your revision. The original interview score stays unchanged.
      </p>
      {g && movement != null && (
        <p className="font-semibold">
          {label(g.key)} {signed(movement)} ·{" "}
          {hit
            ? "Goal reached"
            : movement > 0
              ? "Improving · keep going"
              : movement === 0
                ? "Unchanged · try another example"
                : "Score dipped · check what you left out"}
        </p>
      )}
      <EvidenceNotes evidence={result.new_evidence} answer={answer} />
      <p>{result.learning_insight}</p>
      {result.new_feedback && (
        <div className="space-y-1">
          <p>
            <b>Keep</b> · {result.new_feedback.strength}
          </p>
          <p>
            <b>Revisit</b> · {result.new_feedback.weakness}
          </p>
          <p>
            <b>Next step</b> · {result.new_feedback.improvement}
          </p>
        </div>
      )}
    </div>
  );
}
export default function Retry({
  item,
  id,
  language,
  open = false,
}: {
  item: TranscriptItem;
  id: string;
  language?: string;
  open?: boolean;
}) {
  const ws = useLearning();
  const [local, setLocal] = useState<Revision | null>(null);
  const [editing, setEditing] = useState(open);
  const [draft, setDraft] = useState(item.answer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signal = useAbortSignal();
  const previous = ws?.revisions.find((r) => r.id === id) ?? local;
  const g = goal(item);
  async function submit() {
    setError("");
    setBusy(true);
    const request = signal();
    try {
      const result = await compareAnswer(item, draft.trim(), language, request);
      if (result.error || result.new_score === null)
        throw new Error(result.learning_insight || "Scoring is unavailable. Your draft is here to retry.");
      const revision = { id, original: item, answer: draft.trim(), result };
      ws?.record(revision);
      setLocal(revision);
      setEditing(false);
    } catch (e) {
      if (!isAbortError(e)) setError(friendlyError(e));
    } finally {
      if (!request.aborted) setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      {g && (
        <div className="coaching space-y-2">
          <p className="ri-eyebrow flex gap-2 items-center">
            <Target size={15} />
            Practice goal · {label(g.key)}
          </p>
          <p className="text-sm">{g.tip}</p>
          <p className="hint">
            {g.score === 10 ? (
              "Maintain 10 on a different example."
            ) : (
              <>
                Your lowest criterion scored {g.score}/10. Aim for {g.target}/10 on this question.
              </>
            )}
          </p>
        </div>
      )}
      {Object.keys(item.scores).length > 0 && (
        <table className="replay-table">
          <thead>
            <tr>
              <th scope="col">Rubric · out of 10</th>
              <th scope="col">First</th>
              {previous && (
                <>
                  <th scope="col">Retry</th>
                  <th scope="col">Change</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {Object.entries(item.scores).map(([k, v]) => {
              const after = previous?.result.new_scores?.[k];
              return (
                <tr key={k} data-focus={k === g?.key}>
                  <th scope="row">
                    {label(k)}
                    <small>{guidance[k]}</small>
                  </th>
                  <td>{v.toFixed(1)}</td>
                  {previous && (
                    <>
                      <td>{after?.toFixed(1) ?? "—"}</td>
                      <td>{after == null ? "—" : signed(after - v)}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <EvidenceNotes evidence={item.evidence} answer={item.answer} />
      {previous && <Comparison revision={previous} />}
      {editing ? (
        <div className="space-y-3">
          <TextArea
            label="Revised answer"
            value={draft}
            onChange={(v) => {
              if (!busy) setDraft(v);
            }}
            rows={5}
          />
          <p className="hint">
            Use your own facts. Revisions are kept in this workspace until refresh or sign-out. AI scores may
            vary.
          </p>
          {error && <Alert kind="error">{error}</Alert>}
          <div className="flex gap-3 flex-wrap">
            <PrimaryButton
              disabled={
                busy ||
                !draft.trim() ||
                draft.trim() === item.answer.trim() ||
                draft.trim() === previous?.answer
              }
              onClick={submit}
            >
              {busy ? "Comparing…" : "Compare attempts"}
              <ArrowRight size={16} />
            </PrimaryButton>
            <SecondaryButton disabled={busy} onClick={() => setEditing(false)}>
              Cancel
            </SecondaryButton>
          </div>
        </div>
      ) : (
        <PrimaryButton
          onClick={() => {
            setDraft(previous?.answer ?? item.answer);
            setEditing(true);
          }}
        >
          <RotateCcw size={15} />
          {previous ? "Try another revision" : "Retry this answer"}
        </PrimaryButton>
      )}
    </div>
  );
}
