import { Keyboard } from "lucide-react";
import { Fragment } from "react";
import PillButton from "@/components/ui/buttons/PillButton";
import Kbd from "@/components/ui/Kbd";
import Modal from "@/components/ui/Modal";
import ModalSection from "@/components/ui/ModalSection";
import {
  formatShortcutKey,
  MODAL_SHORTCUTS,
  PREVIEW_SHORTCUTS,
  type Shortcut,
  SWIPE_SHORTCUTS,
} from "@/lib/shortcuts";

const SHORTCUT_GROUPS: { title: string; shortcuts: Shortcut[] }[] = [
  { title: "Swiping", shortcuts: Object.values(SWIPE_SHORTCUTS) },
  { title: "Preview", shortcuts: Object.values(PREVIEW_SHORTCUTS) },
  { title: "Dialogs", shortcuts: Object.values(MODAL_SHORTCUTS) },
];

interface ShortcutsHelpProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

const ShortcutsHelp = ({ open, onOpen, onClose }: ShortcutsHelpProps) => {
  return (
    <>
      <PillButton
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        icon={<Keyboard className="size-3.5 shrink-0" />}
        className="phone-landscape:hidden hidden md:inline-flex"
      >
        Shortcuts
      </PillButton>
      {open && (
        <Modal icon={Keyboard} title="Keyboard shortcuts" onClose={onClose}>
          {SHORTCUT_GROUPS.map(({ title, shortcuts }) => (
            <ModalSection key={title} title={title}>
              {shortcuts.map(({ keys, label }) => (
                <div key={label} className="flex items-center justify-between gap-4 px-4 py-2">
                  <span className="text-sm">{label}</span>
                  <span className="flex items-center gap-1">
                    {keys.map((key, index) => (
                      <Fragment key={key}>
                        {index > 0 && (
                          <span aria-hidden="true" className="text-muted text-xs">
                            /
                          </span>
                        )}
                        <Kbd>{formatShortcutKey(key)}</Kbd>
                      </Fragment>
                    ))}
                  </span>
                </div>
              ))}
            </ModalSection>
          ))}
        </Modal>
      )}
    </>
  );
};

export default ShortcutsHelp;
