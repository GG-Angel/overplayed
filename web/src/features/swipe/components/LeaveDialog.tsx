import { Play, TriangleAlert, Undo2 } from "lucide-react";
import Button from "@/components/ui/buttons/Button";
import Modal from "@/components/ui/Modal";
import { useUnsavedCutsStore } from "../store/unsavedCutsStore";

const LeaveDialog = () => {
  const pendingNavigate = useUnsavedCutsStore((state) => state.pendingNavigate);
  const stay = useUnsavedCutsStore((state) => state.stay);
  const proceed = useUnsavedCutsStore((state) => state.proceed);

  if (!pendingNavigate) {
    return null;
  }

  return (
    <Modal
      icon={TriangleAlert}
      title="Leave without submitting?"
      onClose={stay}
      footer={
        <>
          <Button icon={Undo2} variant="secondary" onClick={proceed}>
            Leave
          </Button>
          <Button icon={Play} variant="primary" onClick={stay}>
            Stay
          </Button>
        </>
      }
    >
      <p className="text-muted">
        Your swipes haven't been submitted yet. If your playlist changes before you return, you'll
        lose your progress.
      </p>
    </Modal>
  );
};

export default LeaveDialog;
