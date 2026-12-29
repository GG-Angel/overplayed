import { useEffect, useRef } from "react";
import { bindShortcuts, type Shortcut } from "@/lib/shortcuts";

const useKeyboardShortcuts = (
  shortcuts: Record<string, Shortcut>,
  handlers: Record<string, () => void>,
  enabled = true
) => {
  const isFocusedByKeyboardRef = useRef<boolean>(false);

  useEffect(() => {
    const handleFocus = () => {
      isFocusedByKeyboardRef.current = Boolean(document.activeElement?.matches(":focus-visible"));
    };

    document.addEventListener("focusin", handleFocus);
    return () => document.removeEventListener("focusin", handleFocus);
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const actions = bindShortcuts(shortcuts, handlers);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      const focused = document.activeElement;
      const pressesButton =
        e.key === " " && isFocusedByKeyboardRef.current && focused?.matches("button");
      const movesSlider = e.key.startsWith("Arrow") && focused?.matches("input[type=range]");
      if (pressesButton || movesSlider) {
        return;
      }

      const action = actions[e.key.toLowerCase()];
      if (!action) {
        return;
      }
      e.preventDefault();
      action();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shortcuts, handlers, enabled]);
};

export default useKeyboardShortcuts;
