interface DropdownMenuSectionProps {
  label: string;
}

const DropdownMenuSection = ({ label }: DropdownMenuSectionProps) => {
  return <p className="text-muted mx-3 my-1.5 text-xs font-semibold">{label}</p>;
};

export default DropdownMenuSection;
