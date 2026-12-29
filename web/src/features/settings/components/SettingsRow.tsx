import type { ReactNode } from "react";

interface SettingsRowProps {
  id: string;
  label: string;
  description: string;
  children: ReactNode;
}

const SettingsRow = ({ id, label, description, children }: SettingsRowProps) => (
  <div className="flex items-center justify-between gap-4 px-4 py-3">
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <p className="text-muted text-sm">{description}</p>
    </div>
    {children}
  </div>
);

export default SettingsRow;
