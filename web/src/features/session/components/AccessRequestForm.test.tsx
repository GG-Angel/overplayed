import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useRequestAccess } from "@/api/generated/queue";
import { createQueryWrapper } from "@/test/api";
import AccessRequestForm from "./AccessRequestForm";

vi.mock("@/lib/env", () => ({ env: { CLOUDFLARE_SITE_KEY: "site-key" } }));

const Form = () => (
  <AccessRequestForm
    initialValues={{ email: "listener@example.com" }}
    submitLabel="Claim my spot"
    notice={undefined}
    requestAccess={useRequestAccess()}
    onRequested={vi.fn()}
    onCheckStatus={vi.fn()}
  />
);

afterEach(() => {
  window.turnstile = undefined;
});

test("a request can only be sent while the Turnstile token is valid", async () => {
  const renderWidget = vi.fn<NonNullable<typeof window.turnstile>["render"]>(() => "widget");
  window.turnstile = { render: renderWidget, remove: vi.fn(), reset: vi.fn() };
  render(<Form />, { wrapper: createQueryWrapper() });
  await waitFor(() => expect(renderWidget).toHaveBeenCalledOnce());
  const [, widget] = renderWidget.mock.calls[0];
  const sendButton = screen.getByRole("button", { name: "Claim my spot" });
  expect(sendButton).toBeDisabled();

  act(() => widget.callback?.("token"));
  expect(sendButton).toBeEnabled();

  act(() => widget["expired-callback"]?.());
  expect(sendButton).toBeDisabled();
});
