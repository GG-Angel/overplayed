import type { ReactNode } from "react";
import QueueOverview, { type QueueOverviewProps } from "./QueueOverview";

type AccessLayoutProps = QueueOverviewProps & {
  children: ReactNode;
};

const AccessLayout = ({ children, ...queue }: AccessLayoutProps) => (
  <>
    <section className="flex flex-col gap-6 w-full max-w-lg">{children}</section>
    <QueueOverview {...queue} />
  </>
);

export default AccessLayout;
