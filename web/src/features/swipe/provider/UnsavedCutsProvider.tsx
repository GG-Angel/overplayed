import { Play, Undo2 } from "lucide-react";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import Button from "@/components/ui/buttons/Button";
import Modal from "@/components/ui/Modal";
import { UnsavedCutsContext } from "./UnsavedCutsContext";

type UnsavedCutsProviderProps = {
  children?: ReactNode;
};

const UnsavedCutsProvider = ({ children }: UnsavedCutsProviderProps) => {
  const [hasUnsavedCuts, setHasUnsavedCuts] = useState(false);
  const [pendingNavigate, setPendingNavigate] = useState<(() => void) | null>(null);

  const updateHasUnsavedCuts = useCallback((value: boolean) => {
    setHasUnsavedCuts(value);
    if (!value) setPendingNavigate(null);
  }, []);

  const leave = useCallback(
    (navigate: () => void) => {
      if (hasUnsavedCuts) setPendingNavigate(() => navigate);
      else navigate();
    },
    [hasUnsavedCuts]
  );

  const contextValue = useMemo(
    () => ({ setHasUnsavedCuts: updateHasUnsavedCuts, leave }),
    [updateHasUnsavedCuts, leave]
  );

  const proceed = () => {
    setPendingNavigate(null);
    pendingNavigate?.();
  };

  return (
    <UnsavedCutsContext.Provider value={contextValue}>
      {children}
      {pendingNavigate && (
        <Modal onClose={() => setPendingNavigate(null)} className="flex flex-col gap-6 max-w-2xl">
          <div className="flex flex-col gap-2">
            <h2>Leave without submitting?</h2>
            <p className="text-muted">
              Your swipes haven't been submitted yet. If your playlist changes before you return,
              you'll lose your progress.
            </p>
          </div>
          <div className="grid grid-cols-2 lg:w-1/2 lg:self-end gap-2">
            <Button icon={Undo2} variant="secondary" onClick={() => proceed()}>
              Leave
            </Button>
            <Button icon={Play} variant="primary" onClick={() => setPendingNavigate(null)}>
              Stay
            </Button>
          </div>
        </Modal>
      )}
    </UnsavedCutsContext.Provider>
  );
};

export default UnsavedCutsProvider;
