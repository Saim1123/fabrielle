import type { Metadata } from "next";
import CatalogEntityEditor from "@/app/admin/catalog-entity-editor";

export const metadata: Metadata = { title: "New category" };

export default function NewCategoryPage() {
  return <CatalogEntityEditor kind="categories" />;
}
