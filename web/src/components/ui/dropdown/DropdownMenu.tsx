import type { ReactNode } from "react";
import Card from "../cards/Card";

type DropdownMenuProps = {
  children: ReactNode;
};

const DropdownMenu = ({ children }: DropdownMenuProps) => {
  return (
    <Card radius="sm" padding="xs" className="w-64 flex-col gap-1">
      {children}
    </Card>
  );
};

export default DropdownMenu;
