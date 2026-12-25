import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import "./hover-border-gradient.css";

export const hoverBorderGradient = "hover-border-gradient";

export type HoverBorderGradientVariant = "primary" | "secondary";

export function hoverBorderGradientClass(
  variant: HoverBorderGradientVariant = "primary",
  className?: string,
) {
  return cn(hoverBorderGradient, `hover-border-gradient--${variant}`, className);
}

export function HoverBorderGradient({
  className,
  type = "button",
  variant = "primary",
  ...props
}: ComponentProps<"button"> & { variant?: HoverBorderGradientVariant }) {
  return (
    <button
      type={type}
      className={hoverBorderGradientClass(variant, className)}
      {...props}
    />
  );
}
