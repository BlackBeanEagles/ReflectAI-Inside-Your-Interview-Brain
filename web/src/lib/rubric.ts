import type { TranscriptItem } from "./types";

export const guidance: Record<string, string> = {
  structure: "Start with the problem, explain your action, then name the result.",
  relevance: "Answer the question in the first sentence. Keep one example that supports it.",
  communication: "Replace a general statement with one concrete action you took.",
  confidence: "State the decision you owned and explain your reasoning.",
  correctness: "Check the central claim against a small example or edge case.",
  clarity: "Lead with the conclusion and define the key term in plain language.",
  depth: "Explain the trade-off and when you would choose a different approach.",
  completeness: "Address each part of the prompt, including constraints and failure cases.",
  accuracy: "Give the precise fact and one condition where it applies.",
  precision: "Trim the setup. Give the answer in one or two sentences.",
  recall_speed: "State the key idea first. The rubric estimates recall from wording.",
  confidence_under_pressure: "Lead with a direct answer and state any uncertainty explicitly.",
};
export function label(name: string) {
  return name.replaceAll("_", " ").replace(/^./, (s) => s.toUpperCase());
}
export function goal(item: TranscriptItem, focusKey?: string) {
  const entry =
    focusKey && Number.isFinite(item.scores[focusKey])
      ? ([focusKey, item.scores[focusKey]] as const)
      : Object.entries(item.scores)
          .filter(([, n]) => Number.isFinite(n))
          .sort(([, a], [, b]) => a - b)[0];
  if (!entry) return null;
  const [key, score] = entry;
  return { key, score, target: Math.min(10, score + 1), tip: guidance[key] || item.feedback.improvement };
}
export function focusItem(items: TranscriptItem[]) {
  return items.reduce<TranscriptItem | undefined>(
    (chosen, item) => (!chosen || (goal(item)?.score ?? 11) < (goal(chosen)?.score ?? 11) ? item : chosen),
    undefined,
  );
}
export function practiceStats(items: TranscriptItem[]) {
  const totals = new Map<string, number[]>();
  for (const item of items)
    for (const [key, value] of Object.entries(item.scores)) {
      if (!Number.isFinite(value)) continue;
      const values = totals.get(key) ?? [];
      values.push(value);
      totals.set(key, values);
    }
  return Array.from(totals, ([key, values]) => ({
    key,
    count: values.length,
    mean: values.reduce((s, n) => s + n, 0) / values.length,
  })).sort((a, b) => a.mean - b.mean);
}
export function signed(value: number) {
  return (value > 0 ? "+" : "") + value.toFixed(1);
}
