import type { ReactNode } from "react";

type ModalSectionProps = {
  title: string;
  description?: string;
  children: ReactNode;
};

const ModalSection = ({ title, description, children }: ModalSectionProps) => (
  <section className="flex flex-col gap-3">
    <div>
      <h3>{title}</h3>
      {description && <p className="text-sm text-muted">{description}</p>}
    </div>
    <div className="divide-y divide-faded overflow-hidden rounded-lg border border-faded">
      {children}
    </div>
  </section>
);

export default ModalSection;
