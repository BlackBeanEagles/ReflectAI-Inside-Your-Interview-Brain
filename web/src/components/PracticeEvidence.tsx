"use client";
import { localDate } from "@/lib/growth";
import Link from "next/link";
import { ArrowRight, Target } from "lucide-react";
import { label } from "@/lib/rubric";
import { mission, quoteFor, type Entry } from "@/lib/growth";
import { useLearning } from "@/lib/learning";
import Retry from "./Retry";

export function Mission({ row, skill, exercise }: { row: Entry; skill: string; exercise?: string }) {
  const ws = useLearning();
  const m = mission(skill);
  const retried = ws?.revisions.some((r) => r.id === row.id && Number.isFinite(r.result.new_scores?.[skill]));
  return (
    <div className="practice-brief">
      <div className="ri-eyebrow">
        <Target size={15} /> {label(skill)} · about {m.time}
      </div>
      <h4>{m.title}</h4>
      <p>{exercise ?? m.exercise}</p>
      <p className="hint">
        Based on question {row.index + 1} · {row.item.scores[skill].toFixed(1)}/10 for{" "}
        {label(skill).toLowerCase()}. {retried ? "Retry completed this visit." : ""}
      </p>
      <Link href={m.href} className="inline-action">
        Practise {label(skill).toLowerCase()} <ArrowRight size={15} />
      </Link>
    </div>
  );
}
export function AnswerRecord({
  row,
  skill,
  badge,
  expanded = false,
}: {
  row: Entry;
  skill: string;
  badge?: string;
  expanded?: boolean;
}) {
  const { item, session, index } = row;
  const note = quoteFor(item, skill);
  return (
    <details className="answer-record" open={expanded}>
      <summary>
        <span>
          {badge ? badge + " · " : ""}
          {label(skill)} {item.scores[skill].toFixed(1)}/10 · Q{index + 1}
        </span>{" "}
        <small>{localDate(session.created_at)}</small>
      </summary>
      <h4>{item.question}</h4>
      <blockquote>{item.answer}</blockquote>
      {note && (
        <p>
          <b>Evaluator on “{note.quote}”</b> · {note.reason}
        </p>
      )}
      {item.feedback.strength && (
        <p>
          <b>Worked</b> · {item.feedback.strength}
        </p>
      )}
      {item.feedback.weakness && (
        <p>
          <b>Gap</b> · {item.feedback.weakness}
        </p>
      )}
      {item.feedback.improvement && (
        <p>
          <b>Try</b> · {item.feedback.improvement}
        </p>
      )}
      <Retry
        id={row.id}
        item={item}
        language={session.report.language ?? undefined}
        focusKey={skill}
        showOriginalEvidence={false}
      />
    </details>
  );
}
