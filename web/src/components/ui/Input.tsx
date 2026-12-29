import type { LucideIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import Card from "./cards/Card";

export type InputProps = ComponentProps<"input"> & {
  label?: string;
  hint?: ReactNode;
  error?: string;
  disabled?: boolean;
  icon?: LucideIcon;
  className?: string;
};

const Input = ({
  id,
  label,
  hint,
  error,
  disabled,
  icon: Icon,
  className,
  ...props
}: InputProps) => {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label ? (
        <label htmlFor={inputId} className="text-sm font-medium">
          {label}
        </label>
      ) : null}
      <Card
        onClick={(event) => event.currentTarget.querySelector("input")?.focus()}
        radius="xs"
        padding="none"
        className={cn(
          "focus-within:border-ring flex h-10 cursor-text items-center gap-2 px-3 transition",
          disabled && "opacity-50"
        )}
      >
        {Icon ? <Icon className="text-muted size-5 shrink-0" /> : null}
        <input id={inputId} className="w-full outline-none" disabled={disabled} {...props} />
      </Card>
      {hint ? <p className="text-muted text-sm">{hint}</p> : null}
      {error ? <p className="text-destructive text-sm">{error}</p> : null}
    </div>
  );
};

export default Input;
