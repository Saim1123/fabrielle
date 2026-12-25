"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ChevronLeftIcon,
  FolderIcon,
  FolderOpenIcon,
  LayoutDashboardIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PlusIcon,
  SettingsIcon,
  TagIcon,
} from "lucide-react";
import { Button } from "@/components/button";
import { HoverBorderGradient, hoverBorderGradientClass } from "@/components/ui/hover-border-gradient";
import { Toaster } from "sonner";
import {
  AdminHeaderActionContext,
  type AdminHeaderAction,
} from "./admin-header-action";

import type { UserRole } from "@/app/generated/prisma/enums";

type AdminShellProps = {
  account: {
    name: string;
    email: string;
    role: Extract<UserRole, "ADMIN" | "SUPER_ADMIN">;
  };
  children: React.ReactNode;
};

const navigation = [
  { label: "Overview", href: "/admin", icon: LayoutDashboardIcon },
  { label: "Products", href: "/admin/products", icon: TagIcon },
  { label: "Categories", href: "/admin/categories", icon: FolderIcon },
  { label: "Collections", href: "/admin/collections", icon: FolderOpenIcon },
  { label: "Settings", href: "/admin/settings", icon: SettingsIcon },
] as const;

function titleForPath(pathname: string): string {
  const current = navigation.find(
    (item) =>
      pathname === item.href ||
      (item.href !== "/admin" && pathname.startsWith(`${item.href}/`)),
  );

  return current?.label ?? "Overview";
}

export default function AdminShell({ account, children }: AdminShellProps) {
  const pathname = usePathname();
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
  const PageIcon = navigation.find((item) => item.label === pageTitle)?.icon ?? LayoutDashboardIcon;
  const initials = account.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "A";

  return (
    <div className="admin-root">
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
                <Link
                  key={item.href}
                  className="admin-nav__link"
                  href={item.href}
                  aria-label={item.label}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Icon size={18} strokeWidth={1.7} />
                  <span className="admin-nav__label">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="admin-sidebar__footer">
            <span className="admin-sidebar__avatar" aria-hidden="true">{initials}</span>
            <span className="admin-sidebar__identity">
              <span className="admin-sidebar__footer-value">{account.name}</span>
              <span className="admin-sidebar__footer-label">
                {account.role === "SUPER_ADMIN" ? "Super administrator" : "Administrator"}
              </span>
            </span>
          </div>
        </aside>

        <div className="admin-main-column">
          <AdminHeaderActionContext.Provider value={registerHeaderAction}>
            <header className="admin-header">
              <div className="flex min-w-0 items-center gap-3.5 max-[760px]:gap-3">
                <button
                  className="admin-sidebar-toggle"
                  type="button"
                  aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-expanded={!sidebarCollapsed}
                  onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                >
                  {sidebarCollapsed ? <PanelLeftOpenIcon size={19} /> : <PanelLeftCloseIcon size={19} />}
                </button>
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
                {headerAction?.title ? (
                  <>
                    <Link
                      className="inline-grid size-8 flex-none place-items-center rounded-full border border-(--fabrielle-border) bg-white text-(--fabrielle-ink) transition-colors duration-150 hover:border-[#c9c9c9] hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
                      href="/admin/products"
                      aria-label="Back to products"
                    >
                      <ChevronLeftIcon size={18} strokeWidth={1.8} />
                    </Link>
                    <nav
                      className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-(--fabrielle-ink-muted)"
                      aria-label="Breadcrumb"
                    >
                      <TagIcon size={18} strokeWidth={1.8} aria-hidden="true" />
                      <Link
                        className="text-inherit no-underline hover:text-(--fabrielle-ink)"
                        href="/admin/products"
                      >
                        Products
                      </Link>
                      <span className="text-[#aaa]" aria-hidden="true">/</span>
                      <h1 className="m-0 max-w-[min(48vw,460px)] truncate text-base font-semibold tracking-normal text-(--fabrielle-ink)">
                        {headerAction.title}
                      </h1>
                    </nav>
                  </>
                ) : (
                  <h1 className="admin-header__title">
                    <span className="admin-header__icon">
                      <PageIcon size={18} aria-hidden="true" />
                    </span>
                    <span>{pageTitle}</span>
                  </h1>
                )}
              </div>

              <div className="admin-header__account">
                {headerAction && HeaderActionIcon ? (
                  <HoverBorderGradient
                    type="submit"
                    variant="primary"
                    form={headerAction.form}
                    disabled={headerAction.disabled}
                  >
                    <HeaderActionIcon size={16} aria-hidden="true" />
                    {headerAction.text}
                  </HoverBorderGradient>
                ) : pathname === "/admin/products" ? (
                  <Button
                    type="link"
                    className={hoverBorderGradientClass("secondary")}
                    href="/admin/products/new"
                    ariaLabel="Add product"
                    text="Product"
                    icon={PlusIcon}
                  />
                ) : null}
              </div>
            </header>

            <main className="admin-content">{children}</main>
          </AdminHeaderActionContext.Provider>
        </div>
      </div>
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
  );
}
