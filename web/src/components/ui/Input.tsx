import type { LucideIcon } from "lucide-react";
import { type ComponentProps, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import Card from "./cards/Card";

export type InputProps = ComponentProps<"input"> & {
  label?: string;
  hint?: string;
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
  const searchRef = useRef<HTMLInputElement>(null);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label && (
        <label htmlFor={inputId} className="font-medium text-sm">
          {label}
        </label>
      )}
      <Card
        onClick={() => searchRef.current?.focus()}
        radius="xs"
        padding="none"
        className={cn(
          "flex items-center gap-2 py-2 px-3 cursor-text focus-within:border-muted transition-opacity",
          disabled && "opacity-50"
        )}
      >
        {Icon && <Icon className="text-muted shrink-0" />}
        <input
          id={inputId}
          ref={searchRef}
          className="w-full outline-none"
          disabled={disabled}
          {...props}
        />
      </Card>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
};

export default Input;
