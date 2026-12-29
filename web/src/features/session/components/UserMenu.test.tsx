import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { createQueryWrapper, stubApi } from "@/test/api";
import { USER } from "@/test/fixtures";
import UserMenu from "./UserMenu";

const push = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

test("opening the statistics closes the menu", async () => {
  stubApi({ "/api/users/me": () => Response.json(USER) });
  render(<UserMenu />, { wrapper: createQueryWrapper() });
  fireEvent.click(await screen.findByRole("button", { name: "Profile picture" }));

  fireEvent.click(screen.getByRole("button", { name: "Statistics" }));

  expect(push).toHaveBeenCalledWith("/statistics");
  expect(screen.queryByRole("button", { name: "Statistics" })).not.toBeInTheDocument();
});
