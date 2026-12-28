import type { ComponentProps } from "react";

const Switch = (props: Omit<ComponentProps<"input">, "type" | "className">) => (
  <input
    type="checkbox"
    className="h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-faded p-1 transition-colors before:block before:size-4 before:rounded-full before:bg-foreground before:transition-transform checked:bg-primary checked:before:translate-x-4"
    {...props}
  />
);

export default Switch;
