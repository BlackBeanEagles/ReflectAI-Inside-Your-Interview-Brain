import { render, screen, fireEvent } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { compareAnswer } from "@/lib/api";
import { goal, focusItem, practiceStats } from "@/lib/rubric";
import Retry from "./Retry";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  compareAnswer: vi.fn(),
}));
const item = {
  round: "technical",
  answer: "We used a cache",
  question: "Why?",
  scores: { clarity: 7, depth: 4 },
  feedback: {},
  final_score: 5.5,
};

it("finds the lowest dimension even when another overall is lower", () => {
  const other = { ...item, final_score: 5, scores: { clarity: 5, depth: 5 } };
  expect(focusItem([other, item])).toBe(item);
  expect(goal(item)?.target).toBe(5);
  expect(goal({ ...item, scores: { depth: 10 } })?.target).toBe(10);
  expect(goal({ ...item, scores: {} })).toBeNull();
  expect(practiceStats([other, item])[0]).toEqual({ key: "depth", count: 2, mean: 4.5 });
});
it("keeps a failed draft and flags a declining criterion despite a higher total", async () => {
  vi.mocked(compareAnswer)
    .mockResolvedValueOnce({ error: true, new_score: null, old_score: 5.5, learning_insight: "Unavailable" })
    .mockResolvedValueOnce({
      error: false,
      new_score: 6.5,
      old_score: 5.5,
      new_scores: { clarity: 10, depth: 3 },
      learning_insight: "Clearer, but thinner.",
    });
  render(<Retry item={item} id="one" open />);
  const button = screen.getByText("Compare attempts");
  expect(button).toBeDisabled();
  const input = screen.getByLabelText("Revised answer");
  fireEvent.change(input, { target: { value: "We cached repeated reads." } });
  fireEvent.click(button);
  expect(await screen.findByText("Unavailable")).toBeVisible();
  expect(input).toHaveValue("We cached repeated reads.");
  fireEvent.click(button);
  expect(await screen.findByText(/Depth -1.0/)).toBeVisible();
  expect(screen.queryByText(/Goal reached/)).toBeNull();
});
it("ignores unverified evidence and supports older replay responses", async () => {
  vi.mocked(compareAnswer).mockResolvedValueOnce({
    error: false,
    new_score: 7,
    old_score: 5.5,
    learning_insight: "A clear edit.",
  });
  render(
    <Retry item={{ ...item, evidence: { depth: { quote: "not found", reason: "Fake" } } }} id="two" open />,
  );
  expect(screen.queryByText("Fake")).toBeNull();
  fireEvent.change(screen.getByLabelText("Revised answer"), { target: { value: "We cached reads." } });
  fireEvent.click(screen.getByText("Compare attempts"));
  expect(await screen.findByText("A clear edit.")).toBeVisible();
  expect(screen.queryByText(/Goal reached/)).toBeNull();
});
