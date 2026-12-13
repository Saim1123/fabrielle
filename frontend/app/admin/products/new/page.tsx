import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "New product" };

export default function NewProductPlaceholderPage() {
  return (
    <section className="admin-section-panel">
      <span className="admin-section-panel__status">Next catalog step</span>
      <h2>Product creation is coming next.</h2>
      <p>The product creation form is not part of this dashboard foundation.</p>
      <Link className="admin-section-panel__back" href="/admin/products">Return to products</Link>
    </section>
  );
}
