import type { ReactNode } from "react";

interface ModalSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

const ModalSection = ({ title, description, children }: ModalSectionProps) => (
  <section className="flex flex-col gap-3">
    <div>
      <h3>{title}</h3>
      {description ? <p className="text-muted text-sm">{description}</p> : null}
    </div>
    <div className="divide-faded border-faded divide-y overflow-hidden rounded-lg border">
      {children}
    </div>
  </section>
);

export default ModalSection;
