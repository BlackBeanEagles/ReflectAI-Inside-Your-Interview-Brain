import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it } from "vitest";
import { ReadinessRing } from "./Studio";
import { PracticeSignals, SkillBars } from "./PracticeSignals";
import { InterviewStatus } from "./AIOrb";
import ProductTour from "./ProductTour";

it("distinguishes an unavailable signal from a measured zero", () => {
  const { rerender } = render(<ReadinessRing score={null} />);
  expect(screen.getByRole("img", { name: "Practice score unavailable" })).toBeVisible();
  rerender(<ReadinessRing score={0} />);
  expect(screen.getByRole("img", { name: "Practice score 0 out of 10" })).toBeVisible();
  rerender(<ReadinessRing score={84} max={100} title="ATS" />);
  expect(screen.getByRole("img", { name: "ATS 84 out of 100" })).toBeVisible();
});
it("shows guidance in an empty workspace without suggesting a score", () => {
  render(<PracticeSignals profile={null} reports={[]} match={null} />);
  expect(screen.getByText("No interview yet")).toBeVisible();
  expect(screen.queryByRole("img")).toBeNull();
});
it("counts only the items scored on each criterion", () => {
  const entry = { answer: "An example", round: "technical", question: "Why?", feedback: {}, final_score: 5 };
  render(
    <SkillBars
      items={[
        { ...entry, scores: { depth: 4, clarity: 6 } },
        { ...entry, scores: { depth: 6 } },
      ]}
    />,
  );
  expect(screen.getByText("5.0")).toBeVisible();
  expect(screen.getByText("6.0")).toBeVisible();
  expect(screen.getByText(/2 answers/)).toBeVisible();
});
it("communicates each interviewer state in text and never fabricates an input signal", () => {
  const { rerender, container } = render(<InterviewStatus state="idle" startedAt={null} />);
  for (const [state, description] of [
    ["idle", "Ready"],
    ["processing", "Processing"],
    ["responding", "Speaking"],
    ["listening", "Recording"],
    ["error", "Needs attention"],
  ] as const) {
    rerender(<InterviewStatus state={state} startedAt={null} />);
    expect(screen.getByRole("status")).toHaveTextContent(description);
    expect(container.querySelector("canvas")).toBeNull();
  }
});
it("lets the user navigate the sample tour without changing their workspace", () => {
  render(<ProductTour />);
  const report = screen.getByRole("button", { name: "Report" });
  fireEvent.click(report);
  expect(report).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("Sample session · Report")).toBeVisible();
});
