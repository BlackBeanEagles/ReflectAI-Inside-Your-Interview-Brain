"use client";
import { wordEdits } from "@/lib/edits";
import { useMemo, useState } from "react";
import { ArrowRight, RotateCcw, Target } from "lucide-react";
import type { Evidence, TranscriptItem } from "@/lib/types";
import { useLearning, type Revision } from "@/lib/learning";
import { compareAnswer } from "@/lib/api";
import { friendlyError, isAbortError, useAbortSignal } from "@/lib/hooks";
import { goal, label, guidance, signed } from "@/lib/rubric";
import { Alert, PrimaryButton, SecondaryButton, TextArea } from "./ui";

export function EvidenceNotes({ evidence, answer }: { evidence?: Evidence; answer: string }) {
  const byExcerpt = new Map<string, Array<{ key: string; reason: string }>>();
  for (const [key, ev] of Object.entries(evidence ?? {})) {
    if (!ev.quote?.trim() || !answer.includes(ev.quote) || !ev.reason?.trim()) continue;
    const group = byExcerpt.get(ev.quote) ?? [];
    group.push({ key, reason: ev.reason });
    byExcerpt.set(ev.quote, group);
  }
  if (!byExcerpt.size) return null;
  return (
    <div className="evidence-grid">
      <h4 className="ri-eyebrow">Your words · AI interpretation</h4>
      {[...byExcerpt].map(([quote, notes]) => (
        <div className="evidence-note" key={quote}>
          <blockquote>“{quote}”</blockquote>
          {notes.map(({ key, reason }) => (
            <p key={key}>
              <strong>{label(key)}</strong> · {reason}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}
function Changed({
  text,
  changes,
  removed = false,
}: {
  text: string;
  changes?: Set<number>;
  removed?: boolean;
}) {
  if (!changes?.size) return text;
  let index = 0;
  return text.split(/(\s+)/).map((word, i) => {
    if (!word.trim() || !changes.has(index++)) return word;
    return removed ? <del key={i}>{word}</del> : <ins key={i}>{word}</ins>;
  });
}
export function Comparison({ revision: r }: { revision: Revision }) {
  const { original: it, result, answer } = r;
  const edits = useMemo(() => wordEdits(it.answer, answer), [it.answer, answer]);
  const [marked, setMarked] = useState(true);
  const g = goal(it, r.focusKey);
  const value = g ? result.new_scores?.[g.key] : null;
  const hit = g && value != null && value >= g.target;
  const movement = g && value != null ? value - g.score : null;
  return (
    <div className="revision-result ri-enter space-y-4 text-sm">
      <span role="status" className="sr-only">
        Comparison ready. Revision scored {result.new_score} out of 10.
      </span>
      <div className="compare-heading">
        <p className="ri-eyebrow">Original question</p>
        <h4>{it.question}</h4>
      </div>
      <div className="diff-tools">
        <span>
          {edits
            ? edits.removed.size + " removed · " + edits.added.size + " added"
            : "Long answers · plain text"}
        </span>
        {edits && (
          <button
            type="button"
            aria-pressed={marked}
            className="inline-action"
            onClick={() => setMarked(!marked)}
          >
            {marked ? "Read without marks" : "Show word changes"}
          </button>
        )}
      </div>
      <div className="answer-pair">
        <div>
          <p className="ri-eyebrow mb-2">First attempt · {it.final_score.toFixed(1)}/10</p>
          <Changed text={it.answer} changes={marked ? edits?.removed : undefined} removed />
        </div>
        <div>
          <p className="ri-eyebrow mb-2">Revision · {result.new_score?.toFixed(1)}/10</p>
          <Changed text={answer} changes={marked ? edits?.added : undefined} />
        </div>
      </div>
      <p className="hint">
        {edits &&
          marked &&
          "Strikethrough shows removals. Underlining shows additions. Moved words count as both. "}
        Same question and rubric. AI scores can vary. Your original scores stay unchanged.
      </p>
      {g && movement != null && (
        <p className="goal-change" data-change={Math.sign(movement)}>
          {label(g.key)} {signed(movement)} ·{" "}
          {hit
            ? "Score target met"
            : movement > 0
              ? "Higher score · check the explanation"
              : movement === 0
                ? "Unchanged · try another example"
                : "Lower score · review the feedback"}
        </p>
      )}
      {result.new_scores && (
        <div className="delta-line" aria-label="Criterion changes">
          {Object.entries(it.scores).map(([key, before]) => {
            const after = result.new_scores?.[key];
            return after == null ? null : (
              <span key={key}>
                {label(key)} {before.toFixed(1)} → {after.toFixed(1)}{" "}
                <b data-change={Math.sign(after - before)}>{signed(after - before)}</b>
              </span>
            );
          })}
        </div>
      )}
      <details className="original-notes">
        <summary>Original evaluation and evidence</summary>
        {Object.entries(it.feedback).map(([name, line]) =>
          line ? (
            <p key={name}>
              <b>{label(name)}</b> · {line}
            </p>
          ) : null,
        )}
        <EvidenceNotes evidence={it.evidence} answer={it.answer} />
      </details>
      <EvidenceNotes evidence={result.new_evidence} answer={answer} />
      <div className="coach-explanation">
        <h4 className="ri-eyebrow mb-2">AI coaching</h4>
        <p>{result.learning_insight}</p>
      </div>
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
  focusKey,
  showOriginalEvidence = true,
}: {
  item: TranscriptItem;
  id: string;
  language?: string;
  open?: boolean;
  focusKey?: string;
  showOriginalEvidence?: boolean;
}) {
  const ws = useLearning();
  const [local, setLocal] = useState<Revision | null>(null);
  const [editing, setEditing] = useState(open);
  const [draft, setDraft] = useState(item.answer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signal = useAbortSignal();
  const previous =
    ws?.revisions.find(
      (r) => r.id === id && r.original.question === item.question && r.original.answer === item.answer,
    ) ?? local;
  const g = goal(item, focusKey);
  async function submit() {
    setError("");
    setBusy(true);
    const request = signal();
    try {
      const result = await compareAnswer(item, draft.trim(), language, request);
      if (result.error || result.new_score === null)
        throw new Error(result.learning_insight || "Scoring is unavailable. Your draft is here to retry.");
      const revision = { id, focusKey, original: item, answer: draft.trim(), result };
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
                You scored {g.score}/10 on {label(g.key).toLowerCase()}. Aim for {g.target}/10 on this
                question.
              </>
            )}
          </p>
        </div>
      )}
      {Object.keys(item.scores).length > 0 && (
        <table className="replay-table">
          {previous && (
            <caption className="text-left hint mb-2">
              Top bar · first attempt. Lower bar · retry, when scored.
            </caption>
          )}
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
                    <div className="meter mt-2">
                      <i style={{ width: v * 10 + "%" }} />
                    </div>
                    {after != null && (
                      <div className="meter meter-after">
                        <i style={{ width: after * 10 + "%" }} />
                      </div>
                    )}
                  </th>
                  <td>{v.toFixed(1)}</td>
                  {previous && (
                    <>
                      <td>{after?.toFixed(1) ?? "—"}</td>
                      <td data-change={after == null ? undefined : Math.sign(after - v)}>
                        {after == null ? "—" : signed(after - v)}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {showOriginalEvidence && !previous && <EvidenceNotes evidence={item.evidence} answer={item.answer} />}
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
