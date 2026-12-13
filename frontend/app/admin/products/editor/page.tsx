import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Product editor" };

export default function ProductEditorPlaceholderPage() {
  return (
    <section className="admin-section-panel">
      <span className="admin-section-panel__status">Next catalog step</span>
      <h2>The product editor is coming next.</h2>
      <p>Product updates will be available here in a future step.</p>
      <Link className="admin-section-panel__back" href="/admin/products">Return to products</Link>
    </section>
  );
}
