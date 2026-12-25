import type { Metadata } from "next";
import CatalogEntityEditor from "@/app/admin/catalog-entity-editor";

export const metadata: Metadata = { title: "New collection" };

export default function NewCollectionPage() {
  return <CatalogEntityEditor kind="collections" />;
}
