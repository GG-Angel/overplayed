import { Square, SquareCheckBig } from "lucide-react";

type CheckboxProps = {
  enabled: boolean;
};

const Checkbox = ({ enabled }: CheckboxProps) => {
  const CheckboxIcon = enabled ? SquareCheckBig : Square;
  return <CheckboxIcon className="text-primary shrink-0" aria-hidden />;
};

export default Checkbox;
