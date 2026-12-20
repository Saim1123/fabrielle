"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { UserRole } from "@/app/generated/prisma/enums";
import { authClient } from "@/lib/auth-client";

type AdminShellProps = {
  account: {
    name: string;
    email: string;
    role: Extract<UserRole, "ADMIN" | "SUPER_ADMIN">;
  };
  children: React.ReactNode;
};

const navigation = [
  { label: "Overview", href: "/admin", icon: "overview" },
  { label: "Products", href: "/admin/products", icon: "products" },
  { label: "Categories", href: "/admin/categories", icon: "categories" },
  { label: "Collections", href: "/admin/collections", icon: "collections" },
  { label: "Settings", href: "/admin/settings", icon: "settings" },
] as const;

function NavigationIcon({ name }: { name: (typeof navigation)[number]["icon"] }) {
  const paths = {
    overview: <><path d="m3.5 10 8.5-7 8.5 7" /><path d="M5.5 9v11h13V9M9.5 20v-6h5v6" /></>,
    products: <><path d="m12 2.8 8.2 4.4v9.6L12 21.2l-8.2-4.4V7.2L12 2.8Z" /><path d="m3.8 7.2 8.2 4.5 8.2-4.5M12 11.7v9.5" /></>,
    categories: <><rect x="3.5" y="3.5" width="7" height="7" rx="1" /><rect x="13.5" y="3.5" width="7" height="7" rx="1" /><rect x="3.5" y="13.5" width="7" height="7" rx="1" /><rect x="13.5" y="13.5" width="7" height="7" rx="1" /></>,
    collections: <><path d="M3.5 7.5h6l2 2h9v9.8h-17V7.5Z" /><path d="M3.5 7.5V5.2h6l2 2h6" /></>,
    settings: <><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="8" cy="18" r="2" /></>,
  };

  return (
    <svg className="admin-nav__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

function titleForPath(pathname: string): string {
  const current = navigation.find(
    (item) => pathname === item.href || (item.href !== "/admin" && pathname.startsWith(`${item.href}/`)),
  );
  return current?.label ?? "Overview";
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1
    ? `${parts[0]?.[0] ?? "F"}${parts.at(-1)?.[0] ?? ""}`
    : parts[0]?.[0] ?? "F"
  ).toUpperCase();
}

export default function AdminShell({ account, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [mobileMenuOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(false);

    try {
      const result = await authClient.signOut();
      if (result.error) {
        setSignOutError(true);
        setSigningOut(false);
        return;
      }

      router.replace("/login");
    } catch {
      setSignOutError(true);
      setSigningOut(false);
    }
  }

  const pageTitle = titleForPath(pathname);

  return (
    <div className="admin-root">
      <div className="admin-layout">
        {mobileMenuOpen ? (
          <button
            className="admin-mobile-backdrop"
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
          />
        ) : null}

        <aside
          className={`admin-sidebar${mobileMenuOpen ? " is-open" : ""}`}
          aria-label="Admin workspace"
        >
          <Link className="admin-brand" href="/admin" aria-label="Fabrielle admin overview">
            <span className="admin-brand__name">FABRIELLE</span>
            <span className="admin-brand__descriptor">Atelier administration</span>
          </Link>

          <button
            className="admin-mobile-close"
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>

          <p className="admin-sidebar__caption">Workspace</p>
          <nav className="admin-nav" aria-label="Admin navigation">
            {navigation.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/admin" && pathname.startsWith(`${item.href}/`));

              return (
                <Link
                  key={item.href}
                  className="admin-nav__link"
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <NavigationIcon name={item.icon} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="admin-sidebar__footer">
            <span className="admin-sidebar__footer-label">Signed in as</span>
            <span className="admin-sidebar__footer-value">
              {account.role === "SUPER_ADMIN" ? "Super administrator" : "Administrator"}
            </span>
          </div>
        </aside>

        <div className="admin-main-column">
          <header className="admin-header">
            <div className="admin-header__left">
              <button
                className="admin-mobile-toggle"
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen(true)}
              >
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                  <path d="M3 5.5h14M3 10h14M3 14.5h14" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
              <h1 className="admin-header__page-title">{pageTitle}</h1>
            </div>

            <div className="admin-header__account">
              {pathname === "/admin/products" ? (
                <Link className="admin-header__add" href="/admin/products/new" aria-label="Add product">
                  <span aria-hidden="true">+</span> Product
                </Link>
              ) : null}
              <div className="admin-account__details">
                <span className="admin-account__name">{account.name}</span>
                <span className="admin-account__meta">{account.email}</span>
              </div>
              <span className="admin-account__avatar" aria-hidden="true">
                {initials(account.name)}
              </span>
              <button
                className="admin-signout"
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
              >
                {signingOut ? "Signing out" : "Sign out"}
              </button>
              {signOutError ? (
                <span className="admin-signout-error" role="status">
                  Sign out could not be completed. Please try again.
                </span>
              ) : null}
            </div>
          </header>

          <main className="admin-content">{children}</main>
        </div>
      </div>
    </div>
  );
}
