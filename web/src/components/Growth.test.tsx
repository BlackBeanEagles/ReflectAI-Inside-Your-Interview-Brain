import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { wordEdits } from "@/lib/edits";
import { uniqueReports } from "@/lib/growth";
import { AnswerDNA } from "./Growth";
import { IntelligenceMap } from "./IntelligenceMap";
import { Comparison, EvidenceNotes } from "./Retry";
import { mission, patterns, originals, historyMatch, projectRows, skillRows } from "@/lib/growth";
import type { TranscriptItem, UserReportItem } from "@/lib/types";
const first: TranscriptItem = {
  question: "Why did you cache the Store API?",
  round: "technical",
  answer: "We cached popular lookups.",
  scores: { depth: 4, clarity: 8 },
  final_score: 6,
  feedback: { strength: "Direct", weakness: "Explain cost", improvement: "Name one alternative" },
  evidence: { depth: { quote: "cached popular lookups", reason: "Trade-off missing" } },
  practice_signal: { kind: "tradeoff", skill: "depth" },
};
const second: TranscriptItem = {
  ...first,
  question: "Why choose a short TTL?",
  answer: "We cached popular lookups for 30 seconds.",
  scores: { depth: 0, clarity: 8 },
  final_score: 4,
};
const session = {
  session_id: "A",
  created_at: "2026-07-02",
  report: {
    summary: "Review caching",
    total_questions: 2,
    transcript: [first, second],
    technical_score: 5,
    stress_score: null,
  },
} as UserReportItem;
const rows = originals([session]);
const profile = { skills: ["Go", "Redis"], projects: ["Store API — Redis and MongoDB"], experience: [] };
it("requires two distinct originals for an observation", () => {
  expect(patterns(rows.slice(0, 1))).toHaveLength(0);
  expect(patterns([rows[0], rows[0]])).toHaveLength(0);
  expect(patterns(rows)[0].support).toHaveLength(2);
});
it("uses rubric-only explanations for unverified model signals", () => {
  const noQuote = rows.map((r) => ({
    ...r,
    item: { ...r.item, evidence: { depth: { quote: "invented", reason: "not there" } } },
  }));
  expect(patterns(noQuote).map((g) => g.key)).toEqual(["score-depth"]);
});
it("does not invent patterns for missing data or high scores", () => {
  expect(patterns([])).toEqual([]);
  expect(
    patterns(rows.map((r) => ({ ...r, item: { ...r.item, practice_signal: null, scores: { depth: 8 } } }))),
  ).toEqual([]);
});
it("keeps a real zero and skips unscored criteria", () => {
  expect(skillRows(rows, "depth").map((r) => r.item.scores.depth)).toEqual([0, 4]);
  expect(skillRows(rows, "structure")).toEqual([]);
  expect(historyMatch(session, "popular", "technical")).toBe(true);
  expect(historyMatch(session, "", "stress")).toBe(false);
});
it("links literal project names to the right questions and whole skill names", () => {
  const [project] = projectRows(profile, rows);
  expect(project.links.map((l) => l.row.index)).toEqual([0]);
  expect(project.skills).toEqual(["Redis"]);
  expect(projectRows(undefined, rows)).toEqual([]);
});
it("shows the selected skill and supports opening the related answer", () => {
  const onSkill = vi.fn();
  render(<IntelligenceMap rows={rows} profiles={{ A: profile }} onSkill={onSkill} />);
  fireEvent.click(screen.getByRole("button", { name: /Project Store API/ }));
  expect(screen.getByText(/Extracted skills named here/)).toHaveTextContent("Redis");
  fireEvent.click(screen.getByRole("button", { name: /Q1 · Named in question/ }));
  fireEvent.click(screen.getByRole("button", { name: "Clarity 8.0" }));
  fireEvent.click(screen.getByRole("button", { name: /Inspect all clarity/ }));
  expect(onSkill).toHaveBeenCalledWith("clarity");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "A-1" } });
  expect(screen.getByText(second.question)).toBeVisible();
});
it("explains recurrence with verified quotes and a targeted mission", () => {
  render(<AnswerDNA rows={rows} />);
  expect(screen.getByText(/2 of 2 original answers/)).toBeVisible();
  expect(screen.getAllByText("Trade-off missing", { exact: false })).toHaveLength(2);
  expect(screen.getByRole("link", { name: "Practise depth" })).toHaveAttribute(
    "href",
    "/practice?focus=depth",
  );
  expect(mission("unknown").href).toBe("/practice");
});
it("marks removed and added occurrences without declaring improvement", () => {
  const { container } = render(
    <Comparison
      revision={{
        id: "A-0",
        original: first,
        answer: "We cached recent requests.",
        result: {
          old_score: first.final_score,
          new_score: 6,
          new_scores: { depth: 4 },
          learning_insight: "Explain it.",
          error: false,
        },
      }}
    />,
  );
  expect(container.querySelector("del")).toHaveTextContent("popular");
  expect(container.querySelector("ins")).toHaveTextContent("recent");
  expect(screen.getByText(/AI scores can vary/)).toBeVisible();
});

it("groups repeated excerpts while preserving both explanations", () => {
  const ev = {
    depth: { quote: "my choice", reason: "Alternative unclear" },
    clarity: { quote: "my choice", reason: "Concise phrasing" },
  };
  render(<EvidenceNotes answer="I explained my choice." evidence={ev} />);
  expect(screen.getAllByText("“my choice”")).toHaveLength(1);
  expect(screen.getByText(/Alternative unclear/)).toBeVisible();
  expect(screen.getByText(/Concise phrasing/)).toBeVisible();
});

it("does not turn the fixed short-answer score into multiple weaknesses", () => {
  const brief = rows.map((r) => ({
    ...r,
    item: {
      ...r.item,
      answer: "Unsure.",
      practice_signal: null,
      evidence: {},
      scores: { clarity: 2, depth: 2, completeness: 2 },
      feedback: { weakness: "Answer is too brief. Please provide a complete response." },
    },
  }));
  expect(patterns(brief).map((p) => p.key)).toEqual(["brief"]);
  expect(patterns(brief.slice(0, 1))).toHaveLength(0);
});

it("does not count the same account and in-visit interview twice or include empty reports", () => {
  const empty = { ...session, session_id: "B", report: { ...session.report, total_questions: 0 } };
  expect(uniqueReports([session, session, empty])).toEqual([session]);
  expect(originals([session, session])).toHaveLength(2);
});
it("requires a search hit in the selected round", () => {
  const both = { ...session, report: { ...session.report, transcript: [first, { ...second, round: "hr" }] } };
  expect(historyMatch(both, "TTL", "technical")).toBe(false);
  expect(historyMatch(both, "TTL", "hr")).toBe(true);
  expect(historyMatch(both, "technical", "")).toBe(true);
});
it("does not turn a standalone skill into a project link", () => {
  expect(
    projectRows({ ...profile, projects: ["Redis — data storage"] }, [
      { ...rows[0], item: { ...first, answer: "I know Redis." } },
    ])[0].links,
  ).toEqual([]);
});
it("tracks moved words and repeated words without a large allocation", () => {
  expect(wordEdits("A B A", "B A A")?.added.size).toBe(1);
  expect(wordEdits("I used C++", "I used C#")?.removed.has(2)).toBe(true);
  expect(wordEdits("word ".repeat(2000), "word ".repeat(2000))).toBeNull();
});
it("opens the requested question and highlights a verified excerpt", () => {
  const { container } = render(
    <IntelligenceMap initial={rows[1].id} rows={rows} profiles={{}} onSkill={vi.fn()} />,
  );
  expect(screen.getByText(second.question)).toBeVisible();
  expect(container.querySelector("mark")).toHaveTextContent("cached popular lookups");
  const btn = screen.getByRole("button", { name: /^Answer / });
  fireEvent.keyDown(btn, { key: "ArrowRight" });
  expect(screen.getByRole("button", { name: /^Skill / })).toHaveFocus();
});
