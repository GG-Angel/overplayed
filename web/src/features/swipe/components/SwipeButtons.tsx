import { Check, Heart, Undo, X } from "lucide-react";
import type { MouseEvent } from "react";
import IconButton from "@/components/ui/buttons/IconButton";
import Tooltip from "@/components/ui/Tooltip";
import SwipeButtonsLayout from "./SwipeButtonsLayout";

interface SwipeButtonsProps {
  onUndo?: () => void;
  onDislike: () => void;
  onLike: () => void;
  onFinish?: () => void;
  canSwipe: boolean;
  canUndo?: boolean;
  canFinish?: boolean;
  splitInLandscape?: boolean;
}

const preventFocus = (event: MouseEvent) => event.preventDefault();

const SwipeButtons = ({
  onUndo,
  onDislike,
  onLike,
  onFinish,
  canSwipe,
  canUndo = false,
  canFinish = false,
  splitInLandscape,
}: SwipeButtonsProps) => (
  <SwipeButtonsLayout
    splitInLandscape={splitInLandscape}
    left={
      <>
        {onUndo ? (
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
        ) : null}
        <Tooltip label="Remove">
          <IconButton
            aria-label="Remove"
            icon={X}
            variant="red"
            onClick={onDislike}
            aria-disabled={!canSwipe}
            onMouseDown={preventFocus}
          />
        </Tooltip>
      </>
    }
    right={
      <>
        <Tooltip label="Keep">
          <IconButton
            aria-label="Keep"
            icon={Heart}
            variant="green"
            onClick={onLike}
            aria-disabled={!canSwipe}
            onMouseDown={preventFocus}
          />
        </Tooltip>
        {onFinish ? (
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
        ) : null}
      </>
    }
  />
);

export default SwipeButtons;
