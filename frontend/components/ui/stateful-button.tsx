"use client";

import { CheckIcon, LoaderCircleIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ComponentProps } from "react";
import { Button as UiButton } from "@/components/ui/button";

// Adapted from Aceternity's stateful button. The caller owns the action state.
export function StatefulButton({ state = "idle", children, ...props }:
  ComponentProps<typeof UiButton> & { state?: "idle" | "loading" | "success" }) {
  const reducedMotion = useReducedMotion();
  return (
    <UiButton {...props} disabled={props.disabled || state === "loading"} aria-busy={state === "loading"}>
      {state !== "idle" && <motion.span className="inline-flex" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.18 }}>
        {state === "loading" ? <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" /> : <CheckIcon />}
      </motion.span>}
      {state === "success" ? "Saved" : children}
    </UiButton>
  );
}

export { StatefulButton as Button };
