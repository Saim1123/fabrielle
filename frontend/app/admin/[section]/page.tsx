import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

const sections = {
  products: {
    title: "Products",
    description: "Product tools will be introduced here in a future step.",
  },
  categories: {
    title: "Categories",
    description: "Category tools will be introduced here in a future step.",
  },
  collections: {
    title: "Collections",
    description: "Collection tools will be introduced here in a future step.",
  },
  settings: {
    title: "Settings",
    description: "Workspace settings will be introduced here in a future step.",
  },
} as const;

type SectionSlug = keyof typeof sections;

export function generateStaticParams() {
  return Object.keys(sections).map((section) => ({ section }));
}

async function AdminSectionContent({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!Object.hasOwn(sections, section)) notFound();

  const content = sections[section as SectionSlug];

  return (
    <section className="admin-section-panel">
      <span className="admin-section-panel__status">Workspace section</span>
      <h2>{content.title}</h2>
      <p>{content.description}</p>
      <Link className="admin-section-panel__back" href="/admin">
        Return to overview
      </Link>
    </section>
  );
}

export default function AdminSectionPage({
  params,
}: PageProps<"/admin/[section]">) {
  return (
    <Suspense fallback={<div className="admin-auth-loading">Loading workspace section…</div>}>
      <AdminSectionContent params={params} />
    </Suspense>
  );
}
