import type { ComponentProps } from "react";

const Switch = (props: Omit<ComponentProps<"input">, "type" | "className">) => (
  <input
    type="checkbox"
    className="bg-faded before:bg-foreground checked:bg-primary h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full p-1 transition-colors before:block before:size-4 before:rounded-full before:transition-transform checked:before:translate-x-4"
    {...props}
  />
);

export default Switch;
