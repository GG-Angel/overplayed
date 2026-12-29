import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import useClickOutside from "./useClickOutside";

const Menu = ({ onClickOutside, enabled }: { onClickOutside: () => void; enabled?: boolean }) => {
  const ref = useClickOutside<HTMLDivElement>(onClickOutside, enabled);
  return (
    <div ref={ref}>
      <button type="button">Inside</button>
    </div>
  );
};

test("only reacts to presses outside the element", () => {
  const onClickOutside = vi.fn();
  render(<Menu onClickOutside={onClickOutside} />);

  fireEvent.mouseDown(screen.getByRole("button", { name: "Inside" }));
  expect(onClickOutside).not.toHaveBeenCalled();

  fireEvent.mouseDown(document.body);
  expect(onClickOutside).toHaveBeenCalledOnce();
});

test("ignores presses outside while disabled", () => {
  const onClickOutside = vi.fn();
  render(<Menu onClickOutside={onClickOutside} enabled={false} />);

  fireEvent.mouseDown(document.body);

  expect(onClickOutside).not.toHaveBeenCalled();
});
