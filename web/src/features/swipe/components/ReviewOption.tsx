import Checkbox from "@/components/ui/Checkbox";
import { cn } from "@/lib/utils";

type ReviewOptionProps = {
  title: string;
  enabled: boolean;
  onToggle: () => void;
  whenEnabled: string;
  whenDisabled: string;
  warnWhen: "enabled" | "disabled";
};

const ReviewOption = ({
  title,
  enabled,
  onToggle,
  whenEnabled,
  whenDisabled,
  warnWhen,
}: ReviewOptionProps) => {
  const isWarning = enabled === (warnWhen === "enabled");

  return (
    <button
      type="button"
      aria-pressed={enabled}
      onClick={onToggle}
      className="w-full flex justify-between items-center gap-4 text-left cursor-pointer select-none"
    >
      <span>
        <span className="block font-medium">{title}</span>
        <span className={cn("block text-sm", isWarning ? "text-destructive" : "text-muted")}>
          {enabled ? whenEnabled : whenDisabled}
        </span>
      </span>
      <Checkbox enabled={enabled} />
    </button>
  );
};

export default ReviewOption;
