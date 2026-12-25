"use client";

import { motion, useMotionTemplate, useMotionValue } from "motion/react";
import type { HTMLAttributes, PointerEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function CardSpotlight({ children, radius = 180, color = "rgb(142 36 84 / 5%)", className, ...props }:
  HTMLAttributes<HTMLDivElement> & { children: ReactNode; radius?: number; color?: string }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const mask = useMotionTemplate`radial-gradient(${radius}px circle at ${x}px ${y}px, white, transparent 80%)`;
  function move(event: PointerEvent<HTMLDivElement>) {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    x.set(event.clientX - left);
    y.set(event.clientY - top);
  }
  return (
    <div className={cn("group/spotlight relative", className)} onPointerMove={move} {...props}>
      <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-150 group-hover/spotlight:opacity-100 group-focus-within/spotlight:opacity-100 motion-reduce:transition-none"
        style={{ backgroundColor: color, maskImage: mask }} />
      {children}
    </div>
  );
}
