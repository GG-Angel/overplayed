import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import useClickOutside from "@/hooks/useClickOutside";
import useKeyboardShortcuts from "@/hooks/useKeyboardShortcuts";
import { MODAL_SHORTCUTS } from "@/lib/shortcuts";
import type { IconComponent } from "@/types/icon";
import IconButton from "./buttons/IconButton";
import Card from "./cards/Card";
import CardHeading from "./cards/CardHeading";

const modalVariants = cva("max-h-full w-full flex-col", {
  variants: {
    size: {
      md: "max-w-lg",
      lg: "h-144 max-w-2xl",
    },
  },
  defaultVariants: { size: "md" },
});

export type ModalProps = VariantProps<typeof modalVariants> & {
  icon: IconComponent;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
};

const Modal = ({ icon, title, onClose, children, footer, size }: ModalProps) => {
  const ref = useClickOutside<HTMLDivElement>(onClose);
  useKeyboardShortcuts(MODAL_SHORTCUTS, { close: onClose });

  return (
    <div className="bg-background/75 fixed top-0 left-0 z-1000 flex size-full items-center justify-center p-4 backdrop-blur-sm">
      <Card ref={ref} className={modalVariants({ size })} padding="none">
        <header className="border-faded flex shrink-0 items-center justify-between gap-2 border-b px-5 py-3">
          <CardHeading icon={icon}>{title}</CardHeading>
          <IconButton
            icon={X}
            size="xs"
            variant="ghost"
            aria-label="Close"
            className="-mr-3"
            onClick={onClose}
          />
        </header>
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">{children}</div>
        {footer ? (
          <footer className="border-faded flex shrink-0 justify-end gap-3 border-t px-5 py-3 *:flex-1 sm:*:flex-none">
            {footer}
          </footer>
        ) : null}
      </Card>
    </div>
  );
};

export default Modal;
