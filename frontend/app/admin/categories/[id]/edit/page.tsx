import type { Metadata } from "next";
import CatalogEntityEditor from "@/app/admin/catalog-entity-editor";

export const metadata: Metadata = { title: "Edit category" };

export default async function EditCategoryPage({ params }: PageProps<"/admin/categories/[id]/edit">) {
  const { id } = await params;
  return <CatalogEntityEditor kind="categories" id={id} />;
}
