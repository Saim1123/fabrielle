import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Overview" };

const workspaceSections = [
  {
    number: "01",
    title: "Products",
    description: "Keep the pieces and details in your catalog in view.",
    href: "/admin/products",
  },
  {
    number: "02",
    title: "Categories",
    description: "Bring structure to the way customers discover the collection.",
    href: "/admin/categories",
  },
  {
    number: "03",
    title: "Collections",
    description: "Gather seasonal edits and stories in one considered place.",
    href: "/admin/collections",
  },
] as const;

export default function AdminOverviewPage() {
  return (
    <div>
      <section className="admin-welcome-panel" aria-labelledby="admin-welcome-title">
        <p className="admin-page-kicker">Fabrielle administration</p>
        <h2 className="admin-welcome-panel__title" id="admin-welcome-title">
          A clear view of the work behind the collection.
        </h2>
        <p className="admin-welcome-panel__copy">
          Welcome to your workspace. The essentials for shaping and caring for the Fabrielle
          catalog are gathered here.
        </p>
      </section>

      <div className="admin-workspace-heading">
        <h2>Workspace</h2>
        <p>Choose an area to continue.</p>
      </div>

      <section className="admin-workspace-grid" aria-label="Workspace sections">
        {workspaceSections.map((section) => (
          <Link className="admin-workspace-card" href={section.href} key={section.href}>
            <span className="admin-workspace-card__number">{section.number}</span>
            <h3>{section.title}</h3>
            <p>{section.description}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
