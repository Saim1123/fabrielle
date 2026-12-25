"use client";

import Link from "next/link";
import { ArrowUpRightIcon, BoxesIcon, CircleCheckIcon, ImageOffIcon, LayersIcon, PackageIcon, PenLineIcon, WarehouseIcon, PlusIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CardSpotlight } from "@/components/ui/card-spotlight";
import { ProductImage } from "@/modules/admin/products/components/product-image";
import type { OverviewData } from "./overview-data";

export function OverviewDashboard({ data }: { data: OverviewData | null }) {
  const metrics = [
    { label: "Total products", value: data?.products, icon: BoxesIcon, href: "/admin/products" },
    { label: "Active products", value: data?.active, icon: CircleCheckIcon, href: "/admin/products?status=ACTIVE" },
    { label: "Draft products", value: data?.drafts, icon: PenLineIcon, href: "/admin/products?status=DRAFT" },
    { label: "Collections", value: data?.collections, icon: LayersIcon, href: "/admin/collections" },
  ];
  const attention = [
    { label: "Draft products", detail: "Review before publishing", value: data?.drafts, icon: PenLineIcon, href: "/admin/products?status=DRAFT" },
    { label: "Missing images", detail: "Active products without images", value: data?.missingImages, icon: ImageOffIcon, href: "/admin/products?status=ACTIVE&attention=images" },
    { label: "Out of stock", detail: "Active products without available stock", value: data?.outOfStock, icon: WarehouseIcon, href: "/admin/products?status=ACTIVE&attention=stock" },
  ];
  return (
    <div className="overview-dashboard">
      <div className="workspace-page-heading overview-heading">
        <div><h2>Catalog</h2><p>Inventory and recent changes across your workspace.</p></div>
        <Link className={buttonVariants({ variant: "primary" })} href="/admin/products/new"><PlusIcon /> Add product</Link>
      </div>
      {!data && <div className="overview-notice" role="alert">Catalog data is unavailable. <button onClick={() => window.location.reload()}>Try again</button></div>}
      <section className="overview-stat-strip" aria-label="Catalog totals">
        {metrics.map(({ label, value, icon: Icon, href }) => (
          <Link href={href} className="overview-stat-link" key={label}>
            <CardSpotlight className="overview-stat" radius={180}>
              <span className="overview-stat__label"><Icon size={16} />{label}</span>
              <span className="overview-stat__value">{value?.toLocaleString("en-US") ?? "—"}</span>
              <ArrowUpRightIcon className="overview-stat__arrow" size={15} />
            </CardSpotlight>
          </Link>
        ))}
      </section>
      <div className="overview-columns">
        <section className="overview-panel" aria-labelledby="attention-heading">
          <div className="overview-panel__heading"><h2 id="attention-heading">Needs attention</h2></div>
          <ul className="overview-attention">
            {attention.map(({ label, detail, value, icon: Icon, href }) => (
              <li key={label}><Link href={href}>
                <span className="overview-row-icon"><Icon size={17} /></span>
                <span className="overview-row-copy"><strong>{label}</strong><small>{detail}</small></span>
                <span className="overview-count">{value?.toLocaleString("en-US") ?? "—"}</span>
                <ArrowUpRightIcon size={15} />
              </Link></li>
            ))}
          </ul>
        </section>
        <section className="overview-panel" aria-labelledby="recent-heading">
          <div className="overview-panel__heading"><h2 id="recent-heading">Recently updated</h2>
            <Link href="/admin/products">View products <ArrowUpRightIcon size={14} /></Link></div>
          {!data ? <p className="overview-empty">Product activity is unavailable.</p> :
            !data.recent.length ? <div className="overview-empty">No products yet. <Link href="/admin/products/new">Add a product</Link></div> :
            <ul className="overview-recent-list">
              {data.recent.map((product) => <li key={product.id}>
                <Link href={`/admin/products/editor?productId=${encodeURIComponent(product.id)}`}>
                  <ProductImage name={product.name} image={product.images[0] ?? null} />
                  <span className="overview-row-copy"><strong>{product.name}</strong><small>{product.category?.name ?? "Uncategorized"}</small></span>
                  <span className={`catalog-status catalog-status--${product.status.toLowerCase()}`}>{product.status.charAt(0) + product.status.slice(1).toLowerCase()}</span>
                </Link>
              </li>)}
            </ul>}
        </section>
      </div>
      <nav className="overview-shortcuts" aria-label="Catalog shortcuts">
        <Link href="/admin/categories"><PackageIcon size={16} /> Categories <ArrowUpRightIcon size={14} /></Link>
        <Link href="/admin/collections"><LayersIcon size={16} /> Collections <ArrowUpRightIcon size={14} /></Link>
      </nav>
    </div>
  );
}

export function OverviewLoading() {
  return <div className="overview-loading" role="status" aria-label="Loading catalog overview">
    <div className="overview-loading__heading" />
    <div className="overview-loading__stats">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div>
    <div className="overview-columns"><span /><span /></div>
  </div>;
}
