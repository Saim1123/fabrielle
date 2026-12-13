import type { Metadata } from "next";

import CollectionManager from "./collection-manager";

export const metadata: Metadata = { title: "Collections" };

export default function AdminCollectionsPage() {
  return <CollectionManager />;
}
