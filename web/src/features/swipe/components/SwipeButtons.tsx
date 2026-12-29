import { Check, Heart, Undo, X } from "lucide-react";
import IconButton from "@/components/ui/buttons/IconButton";
import Tooltip from "@/components/ui/Tooltip";
import { cn } from "@/lib/utils";

type SwipeButtonsProps = {
  onUndo?: () => void;
  onDislike: () => void;
  onLike: () => void;
  onFinish?: () => void;
  canSwipe: boolean;
  canUndo?: boolean;
  canFinish?: boolean;
  splitInLandscape?: boolean;
};

const SwipeButtons = ({
  onUndo,
  onDislike,
  onLike,
  onFinish,
  canSwipe,
  canUndo = false,
  canFinish = false,
  splitInLandscape = false,
}: SwipeButtonsProps) => {
  return (
    <div className={cn("flex items-end gap-3", splitInLandscape && "phone-landscape:contents")}>
      <div
        className={cn(
          "flex items-end gap-3",
          splitInLandscape &&
            "phone-landscape:col-start-1 phone-landscape:row-start-2 phone-landscape:flex-col phone-landscape:items-center"
        )}
      >
        {onUndo && (
          <Tooltip label="Undo">
            <IconButton
              aria-label="Undo"
              icon={Undo}
              size="sm"
              variant="yellow"
              onClick={onUndo}
              disabled={!canUndo}
            />
          </Tooltip>
        )}
        <Tooltip label="Remove">
          <IconButton
            aria-label="Remove"
            icon={X}
            variant="red"
            onClick={onDislike}
            disabled={!canSwipe}
          />
        </Tooltip>
      </div>
      <div
        className={cn(
          "flex items-end gap-3",
          splitInLandscape &&
            "phone-landscape:col-start-3 phone-landscape:row-start-2 phone-landscape:flex-col-reverse phone-landscape:items-center"
        )}
      >
        <Tooltip label="Keep">
          <IconButton
            aria-label="Keep"
            icon={Heart}
            variant="green"
            onClick={onLike}
            disabled={!canSwipe}
          />
        </Tooltip>
        {onFinish && (
          <Tooltip label="Finish">
            <IconButton
              aria-label="Finish"
              icon={Check}
              size="sm"
              variant="blue"
              onClick={onFinish}
              disabled={!canFinish}
            />
          </Tooltip>
        )}
      </div>
    </div>
  );
};

export default SwipeButtons;
