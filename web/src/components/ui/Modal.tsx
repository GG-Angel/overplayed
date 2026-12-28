import { X } from "lucide-react";
import type { ReactNode } from "react";
import useClickOutside from "@/hooks/useClickOutside";
import useKeyboardShortcuts from "@/hooks/useKeyboardShortcuts";
import { MODAL_SHORTCUTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import type { IconComponent } from "@/types/icon";
import Card from "./cards/Card";
import CardHeading from "./cards/CardHeading";

export type ModalProps = {
  icon: IconComponent;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
};

const Modal = ({ icon, title, onClose, children, footer, className }: ModalProps) => {
  const ref = useClickOutside<HTMLDivElement>(onClose);
  useKeyboardShortcuts(MODAL_SHORTCUTS, { close: onClose });

  return (
    <div className="flex items-center justify-center fixed top-0 left-0 size-full z-1000 p-4 backdrop-blur-sm bg-background/75">
      <Card
        ref={ref}
        className={cn("max-h-full w-full max-w-lg flex-col", className)}
        padding="none"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-faded px-5 py-3">
          <CardHeading icon={icon}>{title}</CardHeading>
          <button
            type="button"
            aria-label="Close"
            className="-mr-2 cursor-pointer rounded-md p-2 text-muted transition-colors hover:text-foreground"
            onClick={onClose}
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">{children}</div>
        {footer && (
          <footer className="flex shrink-0 justify-end gap-2 border-t border-faded px-5 py-3 *:flex-1 sm:*:flex-none">
            {footer}
          </footer>
        )}
      </Card>
    </div>
  );
};

export default Modal;
