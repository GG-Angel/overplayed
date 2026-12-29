import type { ReactNode } from "react";

const AccessFormFields = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-4">{children}</div>
);

export default AccessFormFields;
