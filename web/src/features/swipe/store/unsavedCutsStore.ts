import { create } from "zustand";

type Navigate = () => void;

interface UnsavedCutsState {
  hasUnsavedCuts: boolean;
  pendingNavigate: Navigate | null;

  setHasUnsavedCuts: (hasUnsavedCuts: boolean) => void;
  leave: (navigate: Navigate) => void;
  stay: () => void;
  proceed: () => void;
}

export const useUnsavedCutsStore = create<UnsavedCutsState>()((set, get) => ({
  hasUnsavedCuts: false,
  pendingNavigate: null,

  setHasUnsavedCuts: (hasUnsavedCuts) => {
    set({ hasUnsavedCuts });
    if (!hasUnsavedCuts) {
      set({ pendingNavigate: null });
    }
  },

  leave: (navigate) => {
    if (get().hasUnsavedCuts) {
      set({ pendingNavigate: navigate });
    } else {
      navigate();
    }
  },

  stay: () => set({ pendingNavigate: null }),

  proceed: () => {
    const { pendingNavigate } = get();
    set({ pendingNavigate: null });
    pendingNavigate?.();
  },
}));
