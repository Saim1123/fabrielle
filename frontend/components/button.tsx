import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { MouseEventHandler } from "react";

interface BaseProps {
  text: string;
  icon: LucideIcon;
  variant?: "primary" | "secondary";
  className?: string;
  ariaLabel?: string;
}

type Props =
  | (BaseProps & {
      type: "link";
      href: string;
      onClick?: never;
      disabled?: never;
    })
  | (BaseProps & {
      type: "submit" | "button" | "reset";
      href?: never;
      onClick?: MouseEventHandler<HTMLButtonElement>;
      disabled?: boolean;
    });

export const Button = (props: Props) => {
  const {
    text,
    icon: Icon,
    variant = "primary",
    className = "",
    ariaLabel,
  } = props;

  const styles = {
    primary: "bg-black text-white hover:bg-neutral-800",
    secondary:
      "bg-white text-neutral-700 border border-neutral-200 hover:bg-neutral-50",
  };
  const classes = `inline-flex items-center gap-1 py-1.5 px-3 rounded-3xl opacity-90 hover:opacity-100 transition ${styles[variant]} ${className}`;

  const content = (
    <>
      <Icon size={16} />
      <span>{text}</span>
    </>
  );

  if (props.type === "link") {
    return (
      <Link className={classes} href={props.href} aria-label={ariaLabel}>
        {content}
      </Link>
    );
  }

  return (
    <button
      className={classes}
      type={props.type}
      onClick={props.onClick}
      disabled={props.disabled}
      aria-label={ariaLabel}
    >
      {content}
    </button>
  );
};
