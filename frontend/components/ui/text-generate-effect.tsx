"use client";

import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export function TextGenerateEffect({ words, className, filter = true, duration = 0.5 }: {
  words: string; className?: string; filter?: boolean; duration?: number;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div className={cn("font-bold", className)}
      initial={reducedMotion ? false : "hidden"} animate="visible"
      variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.08 } } }}>
      {words.split(" ").map((word, index) => (
        <motion.span key={word + index}
          variants={{
            hidden: { opacity: 0, filter: filter ? "blur(8px)" : "none" },
            visible: { opacity: 1, filter: "none", transition: { duration } },
          }}>{word}{" "}</motion.span>
      ))}
    </motion.div>
  );
}
