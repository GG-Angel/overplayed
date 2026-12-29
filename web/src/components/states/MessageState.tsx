import { cva, type VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";
import type { IconComponent } from "@/types/icon";
import Button, { type ButtonProps } from "../ui/buttons/Button";

const kaomojiVariants = cva("xs:text-5xl text-4xl font-bold", {
  variants: {
    tone: {
      neutral: "text-muted",
      negative: "text-destructive",
      positive: "text-success",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export interface MessageAction {
  label: string;
  onClick: () => void;
  icon?: IconComponent;
  variant?: ButtonProps["variant"];
}

type MessageStateProps = VariantProps<typeof kaomojiVariants> & {
  kaomoji: string;
  title: string;
  subtitle?: ReactNode;
  /** Falsy entries are dropped, so conditional actions can stay inline. */
  actions?: (MessageAction | false | null | undefined)[];
};

const MessageState = ({ kaomoji, title, subtitle, actions, tone }: MessageStateProps) => {
  const shownActions = actions?.filter((action): action is MessageAction => Boolean(action)) ?? [];

  return (
    <main className="flex h-full flex-col justify-center gap-4">
      <div className="text-center">
        <p className={kaomojiVariants({ tone })}>{kaomoji}</p>
        <p className="heading-3 mt-2">{title}</p>
        {subtitle}
      </div>
      {shownActions.length > 0 && (
        <div className="xs:grid-flow-col xs:auto-cols-fr grid w-full max-w-lg grid-cols-1 gap-3 self-center *:w-full">
          {shownActions.map(({ label, onClick, icon, variant }) => (
            <Button key={label} icon={icon} variant={variant} onClick={onClick}>
              {label}
            </Button>
          ))}
        </div>
      )}
    </main>
  );
};

export default MessageState;
