import { create } from "zustand";

type UnsavedCutsState = {
  hasUnsavedCuts: boolean;
  pendingNavigate: (() => void) | null;
  setHasUnsavedCuts: (hasUnsavedCuts: boolean) => void;
  leave: (navigate: () => void) => void;
  stay: () => void;
  proceed: () => void;
};

export const useUnsavedCutsStore = create<UnsavedCutsState>()((set, get) => ({
  hasUnsavedCuts: false,
  pendingNavigate: null,
  setHasUnsavedCuts: (hasUnsavedCuts) =>
    set(hasUnsavedCuts ? { hasUnsavedCuts } : { hasUnsavedCuts, pendingNavigate: null }),
  leave: (navigate) => {
    if (get().hasUnsavedCuts) set({ pendingNavigate: navigate });
    else navigate();
  },
  stay: () => set({ pendingNavigate: null }),
  proceed: () => {
    const { pendingNavigate } = get();
    set({ pendingNavigate: null });
    pendingNavigate?.();
  },
}));
