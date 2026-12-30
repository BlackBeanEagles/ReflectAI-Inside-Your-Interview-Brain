import { describe, expect, it } from "vitest";
import { reconcile, verifyReport } from "./recovery";

const first = {
  question: "Why cache?",
  answer: "Fewer slow reads.",
  round: "technical",
  final_score: 7,
  scores: { depth: 7 },
  feedback: { strength: "Clear", weakness: "No metric", improvement: "Quantify" },
  evidence: { depth: { quote: "slow reads", reason: "Identifies the problem" } },
};
const second = { ...first, question: "What changed?", answer: "Latency fell by half." };
const history = { session_id: "visit", count: 1, interactions: [first] };
const saved = {
  sessionId: "visit",
  currentQuestion: first.question,
  evaluated: true,
  storedCount: 1,
  scoreHistory: [7],
};
const pending = { ...first, session_id: "visit", expected_count: 0, round_type: "technical" };

describe("recovering a live interview", () => {
  it("rehydrates an evaluated answer and verified evidence without scoring it again", () => {
    expect(reconcile(saved, history)).toMatchObject({
      id: "visit-0",
      answer: first.answer,
      evaluation: { feedback: first.feedback, evidence: first.evidence },
    });
  });
  it("keeps the second answer at the second position after resuming", () => {
    const next = { ...saved, currentQuestion: second.question, storedCount: 2, scoreHistory: [7, 7] };
    expect(reconcile(next, { ...history, count: 2, interactions: [first, second] })).toMatchObject({
      id: "visit-1",
      answer: second.answer,
    });
  });
  it("never copies earlier feedback onto the draft of a later answer", () => {
    expect(reconcile({ ...saved, evaluated: false }, history)).toBeNull();
    expect(
      reconcile({ ...saved, currentQuestion: second.question, scoreHistory: [7, 5] }, history),
    ).toBeNull();
  });
  it("recognizes a committed save after its response is lost", () => {
    expect(reconcile({ ...saved, storedCount: 0, pending }, history)).toMatchObject({
      count: 1,
      id: "visit-0",
    });
  });
  it("leaves an unsent save pending for retry", () => {
    expect(
      reconcile({ ...saved, storedCount: 0, pending }, { ...history, interactions: [], count: 0 }),
    ).toBeNull();
  });
  it("rejects an unrelated write in the same position", () => {
    expect(() =>
      reconcile({ ...saved, storedCount: 0, pending: { ...pending, answer: "Other" } }, history),
    ).toThrow(/changed/);
  });
  it("rejects expired, inconsistent and cross-session snapshots", () => {
    for (const stale of [
      { ...history, session_id: "other" },
      { ...history, count: 0 },
      { ...history, count: 0, interactions: [] },
    ]) {
      expect(() => reconcile(saved, stale)).toThrow(/changed/);
    }
  });
  it("keeps incomplete or empty reports out of the workspace", () => {
    expect(() => verifyReport({ total_questions: 0, transcript: [] }, 1)).toThrow(/No saved/);
    expect(() => verifyReport({ total_questions: 1, transcript: [second] }, 2)).toThrow(/does not match/);
    expect(() => verifyReport({ total_questions: 2, transcript: [second] }, 2)).toThrow(/does not match/);
    expect(() => verifyReport({ total_questions: 2, transcript: [first, second] }, 2)).not.toThrow();
  });
});
