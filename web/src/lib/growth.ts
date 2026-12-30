import type { CleanedResume, PracticeSignal, TranscriptItem, UserReportItem } from "./types";
import { guidance, label, practiceStats } from "./rubric";

export type Entry = { id: string; index: number; session: UserReportItem; item: TranscriptItem };
// The same interview can arrive from the current visit and the account.
export function uniqueReports(reports: UserReportItem[]) {
  const seen = new Set<string>();
  return reports.filter(({ session_id, report }) => {
    if (report.total_questions <= 0 || seen.has(session_id)) return false;
    seen.add(session_id);
    return true;
  });
}
export function originals(reports: UserReportItem[]): Entry[] {
  return uniqueReports(reports).flatMap((session) =>
    (session.report.transcript ?? []).map((item, index) => ({
      id: session.session_id + "-" + index,
      index,
      session,
      item,
    })),
  );
}
export function quoteFor(item: TranscriptItem, key: string) {
  const ev = item.evidence?.[key];
  return ev?.quote?.trim() && item.answer.includes(ev.quote) && ev.reason?.trim() ? ev : null;
}

export const issues = {
  ownership: [
    "Personal contribution",
    "The feedback asks what you personally decided or did.",
    "Your interviewer needs to distinguish your work from the team’s result.",
    "Retell the story in two sentences. Start one with “I decided” and the other with “We delivered”.",
  ],
  outcome: [
    "Evidence of impact",
    "The evaluator wanted a more concrete result.",
    "A verifiable outcome gives your claim context.",
    "Name a before and after. If you have no numbers, describe a change you observed.",
  ],
  example: [
    "Concrete examples",
    "A claim needed a specific example.",
    "An example lets the interviewer test the claim.",
    "Pick one incident and explain what you actually did.",
  ],
  tradeoff: [
    "Technical trade-offs",
    "The evaluation flagged a missing alternative or cost.",
    "Comparing options shows how you make decisions.",
    "Name the alternative, the constraint and when you would reverse the decision.",
  ],
  reasoning: [
    "Explaining a decision",
    "The reasoning behind a choice was unclear.",
    "A choice is easier to assess when you explain the constraint.",
    "Explain one choice using “because”, then give a counterexample.",
  ],
  sequence: [
    "Answer structure",
    "The order of the story was hard to follow.",
    "A clear sequence makes your contribution easier to follow.",
    "Try four lines for situation, task, action and result.",
  ],
  coverage: [
    "Covering the question",
    "A part of the question needed more attention.",
    "Skipping one requirement can leave a good explanation incomplete.",
    "Split the question into parts. Give each part a direct answer.",
  ],
} satisfies Record<PracticeSignal["kind"], string[]>;
export const drills: Record<string, [string, string]> = {
  structure: ["Tell a four-part story", "3 min"],
  relevance: ["Lead with the answer", "2 min"],
  communication: ["Replace a generality", "3 min"],
  confidence: ["Name your decision", "2 min"],
  correctness: ["Test a claim", "4 min"],
  clarity: ["Explain it in plain language", "2 min"],
  depth: ["Defend a trade-off", "2 min"],
  completeness: ["Cover every constraint", "4 min"],
  accuracy: ["Check one key fact", "2 min"],
  precision: ["Answer in two sentences", "1 min"],
  recall_speed: ["Start with the key idea", "1 min"],
  confidence_under_pressure: ["Give a direct response", "1 min"],
};
export function mission(key: string) {
  const [title, time] = Object.hasOwn(drills, key) ? drills[key] : ["Practise " + label(key), "3 min"];
  return {
    title,
    time,
    exercise: Object.hasOwn(guidance, key)
      ? guidance[key]
      : "Review the evaluator’s suggestion and revise one sentence.",
    href: Object.hasOwn(guidance, key) ? "/practice?focus=" + encodeURIComponent(key) : "/practice",
  };
}
export type Pattern = {
  key: string;
  name: string;
  description: string;
  why: string;
  exercise: string;
  support: { row: Entry; skill: string }[];
};
export function patterns(rows: Entry[]) {
  const groups = new Map<string, Pattern>();
  const add = (key: string, copy: string[], row: Entry, skill: string) => {
    const [name, description, why, exercise] = copy;
    const group: Pattern = groups.get(key) ?? { key, name, description, why, exercise, support: [] };
    if (!group.support.some((v) => v.row.id === row.id)) group.support.push({ row, skill });
    groups.set(key, group);
  };
  for (const row of rows) {
    const it = row.item,
      signal = it.practice_signal;
    // This is the precise feedback returned by the short-answer guard,
    // which assigns one fixed result across the rubric without an AI review.
    if (
      it.feedback.weakness === "Answer is too brief. Please provide a complete response." &&
      it.round !== "stress"
    ) {
      const skill = ["structure", "completeness", ...Object.keys(it.scores)].find((k) =>
        Number.isFinite(it.scores[k]),
      );
      if (skill)
        add(
          "brief",
          [
            "Answers too brief",
            "These responses received the automatic short-answer score.",
            "There was too little detail to judge individual skills independently.",
            "Choose one question below. Explain what happened, your part in it and the result in three sentences.",
          ],
          row,
          skill,
        );
      continue;
    }
    const verified =
      signal &&
      Object.hasOwn(issues, signal.kind) &&
      Number.isFinite(it.scores[signal.skill]) &&
      quoteFor(it, signal.skill);
    if (verified) add("cue-" + signal.kind, issues[signal.kind], row, signal.skill);
    for (const [key, value] of Object.entries(it.scores)) {
      if (
        (verified && signal.skill === key) ||
        !Number.isFinite(value) ||
        value >= 6 ||
        !Object.hasOwn(guidance, key)
      )
        continue;
      if (!quoteFor(it, key) && !it.feedback.weakness?.trim()) continue;
      add(
        "score-" + key,
        [
          label(key) + " below 6",
          "These answers scored below 6/10 on " + label(key).toLowerCase() + ".",
          "Review the feedback to see whether the same issue explains each score.",
          mission(key).exercise,
        ],
        row,
        key,
      );
    }
  }
  return [...groups.values()]
    .filter((g) => g.support.length >= 2)
    .sort((a, b) => b.support.length - a.support.length);
}
export function skillRows(rows: Entry[], key: string) {
  return rows
    .filter((r) => Number.isFinite(r.item.scores[key]))
    .sort((a, b) => a.item.scores[key] - b.item.scores[key]);
}
export function skillSummary(rows: Entry[]) {
  return practiceStats(rows.map((r) => r.item));
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .trim();
export function mentions(text: string, term: string) {
  return !!norm(term) && (" " + norm(text) + " ").includes(" " + norm(term) + " ");
}
// Only connect the profile captured for this session. Surface the exact overlap
// for inspection instead of assigning a topic by semantic similarity.
export function projectRows(profile: CleanedResume | undefined, rows: Entry[]) {
  return (profile?.projects ?? []).map((detail, index) => {
    const name = detail.split(/\s+[—–-]\s+|:\s+/)[0].trim() || detail;
    const skills = profile!.skills.filter((s) => mentions(detail, s));
    const links = rows.flatMap((row) => {
      const match = [row.item.question, row.item.answer]
        .map(
          (v) =>
            norm(name).length >= 4 &&
            !profile?.skills.some((s) => norm(s) === norm(name)) &&
            mentions(v, name),
        )
        .findIndex(Boolean);
      return match < 0 ? [] : [{ row, source: match === 0 ? "question" : "answer" }];
    });
    return { index, detail, name, skills, links };
  });
}
export function historyMatch(session: UserReportItem, filter: string, round: string) {
  const r = session.report;
  const entries = r.transcript ?? [];
  const inRound =
    !round ||
    (round === "hr" ? r.hr_score : round === "stress" ? r.stress_score : r.technical_score) != null ||
    entries.some((it) => it.round === round);
  return (
    inRound &&
    [
      session.created_at.slice(0, 10),
      localDate(session.created_at, true),
      round ? "" : r.summary,
      ...entries
        .filter((it) => !round || it.round === round)
        .flatMap((it) => [it.round, it.question, it.answer, ...Object.keys(it.scores).map(label)]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(filter.trim().toLowerCase())
  );
}

export function localDate(value: string, time = false) {
  const dt = new Date(value);
  if (!Number.isFinite(dt.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(time ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(dt);
}
