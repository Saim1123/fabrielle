"use client";

import { createContext, useContext } from "react";
import type { LucideIcon } from "lucide-react";

export type AdminHeaderAction = {
  text: string;
  icon: LucideIcon;
  form: string;
  disabled?: boolean;
  title?: string;
  state?: "idle" | "loading" | "success";
  placement?: "header" | "footer";
};

type RegisterAdminHeaderAction = (action: AdminHeaderAction | null) => void;

export const AdminHeaderActionContext =
  createContext<RegisterAdminHeaderAction | null>(null);

export function useAdminHeaderAction(): RegisterAdminHeaderAction {
  const register = useContext(AdminHeaderActionContext);
  if (!register) {
    throw new Error("Admin header actions must be used inside AdminShell.");
  }
  return register;
}
