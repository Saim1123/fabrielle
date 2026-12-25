"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRightIcon,
  BoxesIcon,
  CircleCheckIcon,
  FolderIcon,
  FolderOpenIcon,
  LayersIcon,
  PackageIcon,
  PenLineIcon,
  PlusIcon,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { hoverBorderGradientClass } from "@/components/ui/hover-border-gradient";
import { SpotlightCard } from "@/components/ui/spotlight-card";
import type { OverviewData } from "./overview-data";

const areas = [
  { title: "Products", description: "Manage pieces, variants and imagery.", href: "/admin/products", icon: PackageIcon },
  { title: "Categories", description: "Organize how customers browse.", href: "/admin/categories", icon: FolderIcon },
  { title: "Collections", description: "Curate seasonal edits and stories.", href: "/admin/collections", icon: FolderOpenIcon },
];

export function OverviewDashboard({ data }: { data: OverviewData | null }) {
  const reduceMotion = useReducedMotion();
  const metrics = [
    { label: "Total products", value: data?.products, icon: BoxesIcon, tone: "violet" },
    { label: "Active products", value: data?.active, icon: CircleCheckIcon, tone: "green" },
    { label: "Draft products", value: data?.drafts, icon: PenLineIcon, tone: "amber" },
    { label: "Collections", value: data?.collections, icon: LayersIcon, tone: "blue" },
  ];

  return (
    <div className="overview-dashboard">
      <motion.section
        className="overview-hero"
        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        aria-labelledby="overview-title"
      >
        <div className="overview-hero__art" aria-hidden="true">
          <div className="overview-hero__glow" />
          <div className="overview-hero__orbit overview-hero__orbit--one" />
          <div className="overview-hero__orbit overview-hero__orbit--two" />
          <div className="overview-hero__orbit overview-hero__orbit--three" />
        </div>
        <div className="overview-hero__content">
          <span className="overview-hero__eyebrow"><span /> Fabrielle workspace</span>
          <h2 id="overview-title">Catalog overview</h2>
          <p>Manage your collection, track catalog activity, and keep your storefront organized.</p>
          <div className="overview-hero__actions">
            <Link className={hoverBorderGradientClass("primary")} href="/admin/products/new">
              <PlusIcon size={17} /> Add product
            </Link>
            <Link className={hoverBorderGradientClass("secondary")} href="/admin/products">
              View products <ArrowUpRightIcon size={16} />
            </Link>
          </div>
        </div>
      </motion.section>

      <section aria-labelledby="catalog-heading">
        <div className="overview-section-heading">
          <div><p>At a glance</p><h2 id="catalog-heading">Catalog activity</h2></div>
          <span className="overview-section-heading__note">Current totals</span>
        </div>
        {!data && <p className="overview-error" role="status">Catalog data is temporarily unavailable. Refresh to try again.</p>}
        <div className="overview-metrics">
          {metrics.map(({ label, value, icon: Icon, tone }) => (
            <SpotlightCard className="overview-metric" key={label}>
              <span className={`overview-metric__icon overview-metric__icon--${tone}`}><Icon size={20} /></span>
              <span className="overview-metric__value">{value === undefined ? "—" : value.toLocaleString("en-US")}</span>
              <span className="overview-metric__label">{label}</span>
            </SpotlightCard>
          ))}
        </div>
      </section>

      <section aria-labelledby="workspace-heading">
        <div className="overview-section-heading">
          <div><p>Quick access</p><h2 id="workspace-heading">Workspace</h2></div>
        </div>
        <div className="overview-areas">
          {areas.map(({ title, description, href, icon: Icon }) => (
            <Link className="overview-area-link" href={href} key={href}>
              <SpotlightCard className="overview-area">
                <span className="overview-area__icon"><Icon size={21} /></span>
                <ArrowUpRightIcon className="overview-area__arrow" size={18} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{description}</p>
                {data && (
                  <span className="overview-area__count">
                    {(title === "Products" ? data.products : title === "Categories" ? data.categories : data.collections).toLocaleString("en-US")} total
                  </span>
                )}
              </SpotlightCard>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="recent-heading">
        <div className="overview-section-heading">
          <div><p>Latest changes</p><h2 id="recent-heading">Recently updated products</h2></div>
          <Link className="overview-view-all" href="/admin/products">View all <ArrowUpRightIcon size={15} /></Link>
        </div>
        <Card className="overview-recent">
          <CardContent className="overview-recent__content">
            {!data ? <p className="overview-empty">Product activity is unavailable.</p> :
              data.recent.length === 0 ? <p className="overview-empty">No products yet. Add your first product to get started.</p> :
              <ul className="overview-recent__list">
                {data.recent.map((product) => (
                  <li key={product.id}>
                    <Link href={`/admin/products/editor?productId=${encodeURIComponent(product.id)}`}>
                      <span className="overview-recent__icon"><PackageIcon size={17} /></span>
                      <span className="overview-recent__name">{product.name}<small>{product.category?.name ?? "Uncategorized"}</small></span>
                      <span className={`overview-status overview-status--${product.status.toLowerCase()}`}>{product.status}</span>
                      <time dateTime={product.updatedAt}>{product.updatedAt.slice(0, 10)}</time>
                      <ArrowUpRightIcon className="overview-recent__arrow" size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export function OverviewLoading() {
  return <div className="overview-loading" role="status" aria-label="Loading catalog overview">
    <div /><div /><div />
  </div>;
}
