export interface Shortcut {
  keys: string[];
  label: string;
}

export const SWIPE_SHORTCUTS = {
  dislike: { keys: ["arrowleft", "a"], label: "Remove" },
  like: { keys: ["arrowright", "d"], label: "Keep" },
  undo: { keys: ["arrowup", "w"], label: "Undo last swipe" },
  shuffle: { keys: ["s"], label: "Shuffle tracks" },
} satisfies Record<string, Shortcut>;

export const PREVIEW_SHORTCUTS = {
  playPause: { keys: [" "], label: "Play / pause" },
  mute: { keys: ["m"], label: "Mute / unmute" },
  skipForward: { keys: ["e"], label: "Skip forward" },
  skipBackward: { keys: ["q"], label: "Skip backward" },
} satisfies Record<string, Shortcut>;

export const MODAL_SHORTCUTS = {
  close: { keys: ["escape"], label: "Close" },
} satisfies Record<string, Shortcut>;

const KEY_LABELS: Record<string, string> = {
  arrowleft: "←",
  arrowright: "→",
  arrowup: "↑",
  arrowdown: "↓",
  " ": "Space",
  escape: "Esc",
};

export function formatShortcutKey(key: string): string {
  return KEY_LABELS[key] ?? key.toUpperCase();
}

export function bindShortcuts(
  shortcuts: Record<string, Shortcut>,
  handlers: Record<string, () => void>
): Record<string, () => void> {
  const actions: Record<string, () => void> = {};

  for (const [id, { keys }] of Object.entries(shortcuts)) {
    for (const key of keys) {
      actions[key] = handlers[id];
    }
  }

  return actions;
}
