import type { LucideIcon } from "lucide-react";

interface Props {
  text: string;
  icon: LucideIcon;
  variant?: "primary" | "secondary";
}

export const Button = ({ text, icon: Icon, variant = "primary" }: Props) => {
  const styles = {
    primary: "bg-black text-white hover:bg-neutral-800",
    secondary:
      "bg-white text-neutral-700 border border-neutral-200 hover:bg-neutral-50",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 py-1.5 px-3 rounded-3xl opacity-90 hover:opacity-100 transition ${styles[variant]}`}
    >
      <Icon size={16} />
      <span>{text}</span>
    </span>
  );
};
