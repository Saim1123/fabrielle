import type { Metadata } from "next";
import CatalogEntityEditor from "@/app/admin/catalog-entity-editor";

export const metadata: Metadata = { title: "Edit collection" };

export default async function EditCollectionPage({ params }: PageProps<"/admin/collections/[id]/edit">) {
  const { id } = await params;
  return <CatalogEntityEditor kind="collections" id={id} />;
}
