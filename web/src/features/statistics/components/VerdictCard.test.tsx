import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import VerdictCard from "./VerdictCard";

test.each([
  { userCutRate: 0.36, verdict: "ruthless" },
  { userCutRate: 0.34, verdict: "balanced" },
  { userCutRate: 0.26, verdict: "balanced" },
  { userCutRate: 0.24, verdict: "forgiving" },
])(
  "a cut rate of $userCutRate against an average of 0.3 is $verdict",
  ({ userCutRate, verdict }) => {
    render(<VerdictCard userCutRate={userCutRate} globalCutRate={0.3} />);

    expect(screen.getByRole("heading", { name: `You're a ${verdict} swiper` })).toBeVisible();
  }
);
