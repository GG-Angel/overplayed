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
      {label && (
        <label htmlFor={inputId} className="font-medium text-sm">
          {label}
        </label>
      )}
      <Card
        onClick={(event) => event.currentTarget.querySelector("input")?.focus()}
        radius="xs"
        padding="none"
        className={cn(
          "flex items-center gap-2 h-10 px-3 cursor-text transition focus-within:border-ring",
          disabled && "opacity-50"
        )}
      >
        {Icon && <Icon className="size-5 text-muted shrink-0" />}
        <input id={inputId} className="w-full outline-none" disabled={disabled} {...props} />
      </Card>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
};

export default Input;
