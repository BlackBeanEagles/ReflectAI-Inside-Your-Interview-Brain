import type { AddInteractionPayload, SessionHistory } from "./api";
import type { EvaluateResponse, ReportResponse } from "./types";

export type Checkpoint = {
  sessionId: string;
  storedCount: number;
  currentQuestion: string | null;
  evaluated?: boolean;
  pending?: AddInteractionPayload;
  scoreHistory: number[];
};

const conflict = "The saved answers have changed. Check the original tab before starting over.";

// The browser holds a position, never a second authoritative transcript.
export function reconcile(checkpoint: Checkpoint, history: SessionHistory) {
  const { sessionId, storedCount, currentQuestion, evaluated, pending, scoreHistory } = checkpoint;
  const { count, interactions } = history;
  if (sessionId !== history.session_id || count !== interactions.length) throw new Error(conflict);
  const last = interactions.at(-1);
  const sameQuestion = !!last && last.question.trim() === currentQuestion?.trim();
  // The server can be ahead by one when the network drops after a commit.
  const confirmed =
    pending &&
    sameQuestion &&
    count === storedCount + 1 &&
    pending.expected_count === storedCount &&
    pending.session_id === sessionId &&
    last.answer === pending.answer &&
    last.final_score === pending.final_score &&
    last.round === pending.round_type;
  if (count !== storedCount && !confirmed) throw new Error(conflict);
  // A locally scored but unsaved answer must never inherit an earlier score.
  if (!evaluated || !sameQuestion || (pending && !confirmed) || (!confirmed && scoreHistory.length > count))
    return null;
  const evaluation: EvaluateResponse = {
    final_score: last.final_score,
    scores: last.scores,
    score_label: "",
    feedback: {
      strength: last.feedback.strength ?? "",
      weakness: last.feedback.weakness ?? "",
      improvement: last.feedback.improvement ?? "",
    },
    evidence: last.evidence,
    practice_signal: last.practice_signal,
  };
  return { answer: last.answer, evaluation, id: sessionId + "-" + (count - 1), count };
}

// Legacy deployments can ignore expected_count. Check before publishing to the workspace.
export function verifyReport(
  report: Pick<ReportResponse, "total_questions" | "transcript">,
  expected: number,
) {
  if (!report.total_questions)
    throw new Error(
      "No saved answers were returned. Your session may have expired. Start a new interview to continue.",
    );
  if (report.total_questions !== expected || report.transcript?.length !== expected)
    throw new Error(
      "The report does not match your saved answers. Check the original tab or retry before starting over.",
    );
}
