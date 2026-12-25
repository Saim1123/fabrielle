"use client";

import Link from "next/link";
import { createContext, useContext, useState, type ComponentProps, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

type SidebarContextProps = {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  animate: boolean;
};
const SidebarContext = createContext<SidebarContextProps | undefined>(undefined);

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used within a SidebarProvider");
  return context;
}

export function SidebarProvider({ children, open, setOpen, animate = true }: {
  children: ReactNode; open?: boolean; setOpen?: React.Dispatch<React.SetStateAction<boolean>>; animate?: boolean;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  return <SidebarContext.Provider value={{ open: open ?? localOpen, setOpen: setOpen ?? setLocalOpen, animate }}>
    {children}
  </SidebarContext.Provider>;
}

export const Sidebar = SidebarProvider;

// The workspace controls its pinned state and mobile drawer independently.
export function SidebarLink({ link, className, children, trailing, ...props }: Omit<ComponentProps<typeof Link>, "href"> & {
  link: { label: string; href: string; icon: ReactNode };
  children?: ReactNode;
  trailing?: ReactNode;
}) {
  const { open, animate } = useSidebar();
  const reducedMotion = useReducedMotion();
  return (
    <Link href={link.href} className={cn("group/sidebar flex items-center gap-2", className)} {...props}>
      {children}
      {link.icon}
      <motion.span className="admin-nav__label" initial={false}
        animate={{ opacity: animate && !open ? 0 : 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.18 }}>{link.label}</motion.span>
      {trailing}
    </Link>
  );
}
