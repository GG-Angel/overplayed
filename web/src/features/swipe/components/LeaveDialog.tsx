import { Play, Undo2 } from "lucide-react";
import Button from "@/components/ui/buttons/Button";
import Modal from "@/components/ui/Modal";
import { useUnsavedCutsStore } from "../store/unsavedCutsStore";

const LeaveDialog = () => {
  const pendingNavigate = useUnsavedCutsStore((state) => state.pendingNavigate);
  const stay = useUnsavedCutsStore((state) => state.stay);
  const proceed = useUnsavedCutsStore((state) => state.proceed);

  if (!pendingNavigate) return null;

  return (
    <Modal onClose={stay} className="flex flex-col gap-6 max-w-2xl">
      <div className="flex flex-col gap-2">
        <h2>Leave without submitting?</h2>
        <p className="text-muted">
          Your swipes haven't been submitted yet. If your playlist changes before you return, you'll
          lose your progress.
        </p>
      </div>
      <div className="grid grid-cols-2 lg:w-1/2 lg:self-end gap-2">
        <Button icon={Undo2} variant="secondary" onClick={proceed}>
          Leave
        </Button>
        <Button icon={Play} variant="primary" onClick={stay}>
          Stay
        </Button>
      </div>
    </Modal>
  );
};

export default LeaveDialog;
