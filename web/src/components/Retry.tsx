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
    <div className="evidence-grid">
      <h4 className="ri-eyebrow">Your words · AI interpretation</h4>
      {rows.map(([key, e]) => (
        <div key={key} className="evidence-note">
          <strong>{label(key)}</strong>
          <blockquote>“{e.quote}”</blockquote>
          <p>{e.reason}</p>
        </div>
      ))}
    </div>
  );
}
function Changed({ before, after }: { before: string; after: string }) {
  const normalize = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const words = new Set(before.split(/\s+/).map(normalize));
  return (
    <>
      {after.split(/(\s+)/).map((word, i) =>
        normalize(word) && !words.has(normalize(word)) ? (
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
    <div className="revision-result ri-enter space-y-4 text-sm" role="status">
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
        Highlights show new wording only. AI scores can vary. Check the evidence and rubric before judging
        progress. Your original scores stay unchanged.
      </p>
      {g && movement != null && (
        <p className="goal-change" data-change={Math.sign(movement)}>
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
