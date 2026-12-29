import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { createQueryWrapper, stubApi } from "@/test/api";
import LandingPage from "./LandingPage";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/features/landing/components/SwipeDemo", () => ({ default: () => null }));

test("says when the global stats could not be loaded", async () => {
  stubApi({ "/api/stats": () => new Response(null, { status: 500 }) });
  render(<LandingPage />, { wrapper: createQueryWrapper() });

  expect(await screen.findByText("Couldn't load the stats.")).toBeVisible();
});
