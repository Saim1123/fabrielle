import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { MouseEventHandler } from "react";
import { Button as UiButton, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface BaseProps {
  text: string;
  icon: LucideIcon;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
  ariaLabel?: string;
}

type Props =
  | (BaseProps & { type: "link"; href: string; onClick?: never; form?: never; disabled?: never })
  | (BaseProps & {
      type: "submit" | "button" | "reset";
      href?: never;
      onClick?: MouseEventHandler<HTMLButtonElement>;
      form?: string;
      disabled?: boolean;
    });

export function Button(props: Props) {
  const { text, icon: Icon, variant = "primary", className, ariaLabel } = props;
  const uiVariant = variant === "danger" ? "destructive" : variant;
  const content = <><Icon size={16} aria-hidden="true" /><span>{text}</span></>;
  if (props.type === "link") {
    return <Link href={props.href} aria-label={ariaLabel}
      className={cn(buttonVariants({ variant: uiVariant }), className)}>{content}</Link>;
  }
  return <UiButton type={props.type} variant={uiVariant} className={className}
    form={props.form} onClick={props.onClick} disabled={props.disabled} aria-label={ariaLabel}>
    {content}
  </UiButton>;
}
