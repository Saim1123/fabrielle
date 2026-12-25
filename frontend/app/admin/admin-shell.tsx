"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useCallback, useEffect, useState } from "react";
import {
  ChevronRightIcon,
  LayoutDashboardIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PlusIcon,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAdminTheme, WorkspaceCommand, WorkspaceProfile, workspaceNavigation as navigation } from "./workspace-tools";
import { Button } from "@/components/ui/button";
import { StatefulButton } from "@/components/ui/stateful-button";
import { Sidebar, SidebarLink } from "@/components/ui/sidebar";
import { Toaster } from "sonner";
import {
  AdminHeaderActionContext,
  type AdminHeaderAction,
} from "./admin-header-action";

import type { UserRole } from "@/app/generated/prisma/enums";

type AdminShellProps = {
  productCount: number | null;
  account: {
    name: string;
    email: string;
    role: Extract<UserRole, "ADMIN" | "SUPER_ADMIN">;
  };
  children: React.ReactNode;
};

function titleForPath(pathname: string): string {
  const current = navigation.find(
    (item) =>
      pathname === item.href ||
      (item.href !== "/admin" && pathname.startsWith(`${item.href}/`)),
  );

  return current?.label ?? "Overview";
}

export default function AdminShell({ account, children, productCount }: AdminShellProps) {
  const pathname = usePathname();
  const { theme } = useAdminTheme();
  const reducedMotion = useReducedMotion();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [registeredHeaderAction, setRegisteredHeaderAction] = useState<{
    pathname: string;
    action: AdminHeaderAction;
  } | null>(null);
  const registerHeaderAction = useCallback(
    (action: AdminHeaderAction | null) => {
      setRegisteredHeaderAction(action ? { pathname, action } : null);
    },
    [pathname],
  );
  const headerAction =
    registeredHeaderAction?.pathname === pathname
      ? registeredHeaderAction.action
      : null;
  const HeaderActionIcon = headerAction?.icon;

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [mobileMenuOpen]);

  const pageTitle = titleForPath(pathname);
  const section = navigation.find((item) => item.label === pageTitle);
  const PageIcon = section?.icon ?? LayoutDashboardIcon;
  const nestedTitle = headerAction?.title ??
    (pathname === "/admin/products/new" ? "New product" :
      pathname === "/admin/products/editor" ? "Product editor" : null);
  return (
    <TooltipProvider delay={350}>
    <div className="admin-root" data-theme={theme}>
      <Sidebar open={!sidebarCollapsed} animate={false}>
      <div className={`admin-layout${sidebarCollapsed ? " admin-layout--collapsed" : ""}`}>
        {mobileMenuOpen && (
          <button
            className="admin-mobile-backdrop"
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        <aside
          className={`admin-sidebar${mobileMenuOpen ? " is-open" : ""}`}
          aria-label="Admin workspace"
        >
          <Link
            className="admin-brand"
            href="/admin"
            aria-label="Fabrielle admin overview"
          >
            <span className="admin-brand__mark" aria-hidden="true">F</span>
            <span>
              <span className="admin-brand__name">Fabrielle</span>
              <span className="admin-brand__descriptor">Administration</span>
            </span>
          </Link>

          <button
            className="admin-mobile-close"
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <path
                d="m5 5 10 10M15 5 5 15"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          </button>

          <p className="admin-sidebar__caption">Workspace</p>
          <nav className="admin-nav" aria-label="Admin navigation">
            {navigation.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/admin" &&
                  pathname.startsWith(`${item.href}/`));

              const Icon = item.icon;

              return (
                <Fragment key={item.href}>
                {item.label === "Products" && <p className="admin-sidebar__caption admin-nav__group-label">Catalog</p>}
                {item.label === "Settings" && <p className="admin-sidebar__caption admin-nav__group-label">Administration</p>}
                <SidebarLink
                  className="admin-nav__link"
                  link={{ href: item.href, label: item.label, icon: <Icon size={18} strokeWidth={1.7} /> }}
                  aria-label={item.label}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  trailing={item.label === "Products" && productCount !== null && !sidebarCollapsed &&
                    <span className="admin-nav__count">{productCount.toLocaleString("en-US")}</span>}
                >
                  {active && <motion.span className="admin-nav__indicator" layoutId="admin-active-navigation"
                    transition={{ duration: reducedMotion ? 0 : 0.18 }} />}
                </SidebarLink>
                </Fragment>
              );
            })}
          </nav>

          <div className="admin-sidebar__footer">
            <WorkspaceProfile name={account.name} email={account.email} collapsed={sidebarCollapsed}
              role={account.role === "SUPER_ADMIN" ? "Super administrator" : "Administrator"} />
          </div>
        </aside>

        <div className="admin-main-column">
          <AdminHeaderActionContext.Provider value={registerHeaderAction}>
            <header className="admin-header">
              <div className="flex min-w-0 items-center gap-3.5 max-[760px]:gap-3">
                <Tooltip><TooltipTrigger render={<button
                  className="admin-sidebar-toggle"
                  type="button"
                  aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-expanded={!sidebarCollapsed}
                  onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                />}>
                  {sidebarCollapsed ? <PanelLeftOpenIcon size={19} /> : <PanelLeftCloseIcon size={19} />}
                </TooltipTrigger><TooltipContent>{sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}</TooltipContent></Tooltip>
                <button
                  className="admin-mobile-toggle"
                  type="button"
                  aria-label="Open navigation menu"
                  aria-expanded={mobileMenuOpen}
                  onClick={() => setMobileMenuOpen(true)}
                >
                  <svg
                    viewBox="0 0 20 20"
                    width="18"
                    height="18"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 5.5h14M3 10h14M3 14.5h14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                  </svg>
                </button>
                <nav className="admin-breadcrumb" aria-label="Breadcrumb">
                  <span className="admin-header__icon" aria-hidden="true">
                    <PageIcon size={18} />
                  </span>
                  {pathname !== "/admin" && (
                    <>
                      <Link href="/admin">Workspace</Link>
                      <ChevronRightIcon size={14} aria-hidden="true" />
                    </>
                  )}
                  {nestedTitle && section ? (
                    <>
                      <Link href={section.href}>{pageTitle}</Link>
                      <ChevronRightIcon size={14} aria-hidden="true" />
                    </>
                  ) : null}
                  <h1 aria-current="page">{nestedTitle ?? pageTitle}</h1>
                </nav>
              </div>

              <div className="admin-header__account">
                <WorkspaceCommand />
                {headerAction && HeaderActionIcon && headerAction.placement !== "footer" ? (
                  <StatefulButton
                    type="submit"
                    state={headerAction.state ?? (headerAction.disabled ? "loading" : "idle")}
                    form={headerAction.form}
                    disabled={headerAction.disabled}
                  >
                    <HeaderActionIcon size={16} aria-hidden="true" />
                    {headerAction.text}
                  </StatefulButton>
                ) : pathname === "/admin/products" ? (
                  <Button nativeButton={false} render={<Link href="/admin/products/new" />}>
                    <PlusIcon /> Add product
                  </Button>
                ) : null}
              </div>
            </header>

            <main className="admin-content">{children}</main>
          </AdminHeaderActionContext.Provider>
        </div>
      </div>
      </Sidebar>
      <Toaster
        position="bottom-center"
        duration={4500}
        visibleToasts={3}
        gap={8}
        closeButton
        theme="light"
        richColors={false}
        toastOptions={{
          classNames: {
            toast: "!rounded-xl !border !border-[#303030] !bg-[#303030] !text-white !shadow-[0_4px_14px_rgba(0,0,0,0.2)]",
            title: "text-sm font-medium !text-white",
            description: "text-sm !text-neutral-300",
            closeButton: "!border-white/20 !bg-transparent !text-white hover:!bg-white/10",
          },
        }}
      />
    </div>
    </TooltipProvider>
  );
}
