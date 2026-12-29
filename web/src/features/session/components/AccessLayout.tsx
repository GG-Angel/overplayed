import type { ReactNode } from "react";
import QueueOverview, { type QueueOverviewProps } from "./QueueOverview";

type AccessLayoutProps = QueueOverviewProps & {
  children: ReactNode;
};

const AccessLayout = ({ children, ...queue }: AccessLayoutProps) => (
  <>
    <section className="flex w-full max-w-lg flex-col gap-6">{children}</section>
    <QueueOverview {...queue} />
  </>
);

export default AccessLayout;
