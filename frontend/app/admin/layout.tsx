import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import AdminShell from "@/app/admin/admin-shell";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/authorization";
import { resolveAdminPageAccess } from "@/lib/admin-page-access.mts";
import { prisma } from "@/lib/prisma";

import "./admin.css";
import "./overview.css";
import "./workspace-theme.css";
import "./catalog-system.css";

export const metadata: Metadata = {
  title: {
    default: "Overview",
    template: "%s | Fabrielle Admin",
  },
  description: "Fabrielle administration workspace.",
};

const loginDestination = "/login";

async function AuthorizedAdminShell({ children }: { children: React.ReactNode }) {
  const access = await resolveAdminPageAccess(requireAdmin);

  if (access.kind === "login-required") redirect(loginDestination);
  if (access.kind === "forbidden") notFound();
  if (access.kind === "unavailable") {
    throw new Error("Admin authorization is currently unavailable.");
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect(loginDestination);

  const productCount = await prisma.product.count().catch(() => null);
  return (
    <AdminShell
      productCount={productCount}
      account={{
        name: session.user.name || "Administrator",
        email: session.user.email,
        role: access.user.role as "ADMIN" | "SUPER_ADMIN",
      }}
    >
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <div className="admin-auth-loading" role="status">
          Loading administration workspace…
        </div>
      }
    >
      <AuthorizedAdminShell>{children}</AuthorizedAdminShell>
    </Suspense>
  );
}
