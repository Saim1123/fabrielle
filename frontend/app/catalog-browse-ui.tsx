import Link from "next/link";

import { formatUsd } from "@/lib/currency.mts";
import {
  buildPublicBrowsePageHref,
  type PublicBrowseDetailResult,
  type PublicBrowseIndexResult,
  type PublicBrowseKind,
  type PublicProductSort,
} from "@/lib/public-browse.mts";
import StorefrontImage from "./storefront-image";
import ProductCardPurchase from "./product-card-purchase";
import WishlistButton from "./wishlist-button";
import { StorefrontAnnouncement, StorefrontFooter, StorefrontHeader } from "./storefront-chrome";

function browsePath(kind: PublicBrowseKind): string {
  return kind === "collection" ? "/collections" : "/categories";
}

function browseNoun(kind: PublicBrowseKind): string {
  return kind === "collection" ? "collection" : "category";
}

function browsePlural(kind: PublicBrowseKind): string {
  return kind === "collection" ? "collections" : "categories";
}

function BrowseShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="storefront-shell">
      <StorefrontAnnouncement />
      <StorefrontHeader />
      {children}
      <StorefrontFooter />
    </div>
  );
}

function CatalogMessage({ title, message, unavailable = false }: { title: string; message: string; unavailable?: boolean }) {
  return (
    <div className="storefront-catalog-note storefront-browse-message" role={unavailable ? "status" : undefined}>
      <span className="storefront-catalog-note__rule" aria-hidden="true" />
      <div>
        <h2>{title}</h2>
        <p>{message}</p>
      </div>
    </div>
  );
}

function CatalogPagination({
  basePath,
  page,
  totalPages,
  hasNextPage,
  hasPreviousPage,
  sort,
}: {
  basePath: string;
  page: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  sort: PublicProductSort;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav className="storefront-browse-pagination" aria-label="Catalog pages">
      <span>Page {page} of {totalPages}</span>
      <div>
        {hasPreviousPage ? <Link href={buildPublicBrowsePageHref(basePath, page - 1, sort)}>Previous</Link> : <span aria-disabled="true">Previous</span>}
        {hasNextPage ? <Link href={buildPublicBrowsePageHref(basePath, page + 1, sort)}>Next</Link> : <span aria-disabled="true">Next</span>}
      </div>
    </nav>
  );
}

function BrowseSortForm({ basePath, sort }: { basePath: string; sort: PublicProductSort }) {
  return (
    <form className="storefront-browse-sort" action={basePath} method="get">
      <label htmlFor="catalog-sort">Sort by</label>
      <select id="catalog-sort" name="sort" defaultValue={sort}>
        <option value="newest">Newest</option>
        <option value="price-asc">Price: low to high</option>
        <option value="price-desc">Price: high to low</option>
      </select>
      <button type="submit">Apply</button>
    </form>
  );
}

export function CatalogIndexView({
  kind,
  result,
}: {
  kind: PublicBrowseKind;
  result: PublicBrowseIndexResult;
}) {
  const title = kind === "collection" ? "Collections" : "Categories";
  const description = kind === "collection"
    ? "Explore the current Fabrielle edits."
    : "Browse the pieces by category.";

  return (
    <BrowseShell>
      <main className="storefront-browse-page">
        <header className="storefront-browse-heading">
          <p className="storefront-eyebrow">Fabrielle · {kind === "collection" ? "The edits" : "The wardrobe"}</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>

        {result.kind === "unavailable" ? (
          <CatalogMessage title={`${title} are temporarily unavailable`} message="Please return shortly to explore the Fabrielle catalog." unavailable />
        ) : result.records.length ? (
          <>
            <div className="storefront-record-grid">
              {result.records.map((record) => {
                const href = `${browsePath(kind)}/${encodeURIComponent(record.slug)}`;
                return (
                  <Link className="storefront-record-card" href={href} key={record.id}>
                    <StorefrontImage
                      src={record.imageUrl}
                      alt={record.imageUrl ? record.name : ""}
                      fallbackLabel={record.name}
                      className="storefront-record-card__image"
                      sizes="(max-width: 560px) 90vw, (max-width: 900px) 45vw, 30vw"
                    />
                    <span className="storefront-record-card__details">
                      <span className="storefront-record-card__name">{record.name}</span>
                      {record.description ? <span className="storefront-record-card__description">{record.description}</span> : null}
                      <span className="storefront-record-card__count">{record.productCount} {record.productCount === 1 ? "piece" : "pieces"}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
            <CatalogPagination
              basePath={browsePath(kind)}
              page={result.pagination.page}
              totalPages={result.pagination.totalPages}
              hasNextPage={result.pagination.hasNextPage}
              hasPreviousPage={result.pagination.hasPreviousPage}
              sort="newest"
            />
          </>
        ) : (
          <CatalogMessage
            title={`No ${browsePlural(kind)} yet`}
            message={`There are no active ${browsePlural(kind)} to show at the moment.`}
          />
        )}
      </main>
    </BrowseShell>
  );
}

export function CatalogDetailView({
  kind,
  result,
  query,
}: {
  kind: PublicBrowseKind;
  result: PublicBrowseDetailResult;
  query: { page: number; sort: PublicProductSort };
}) {
  if (result.kind === "unavailable") {
    return (
      <BrowseShell>
        <main className="storefront-browse-page">
          <CatalogMessage title="The catalog is temporarily unavailable" message="Please return shortly to explore the Fabrielle catalog." unavailable />
        </main>
      </BrowseShell>
    );
  }
  if (result.kind === "not-found") return null;

  const { record, products, pagination } = result;
  const basePath = `${browsePath(kind)}/${encodeURIComponent(record.slug)}`;
  const title = kind === "collection" ? "The collection" : "The category";
  const recordImage = record.imageUrl ?? products[0]?.image?.url ?? null;

  return (
    <BrowseShell>
      <main className="storefront-browse-page storefront-browse-page--detail">
        <section className="storefront-browse-detail" aria-labelledby="browse-detail-title">
          <div className="storefront-browse-detail__copy">
            <p className="storefront-eyebrow">{title}</p>
            <h1 id="browse-detail-title">{record.name}</h1>
            {record.description ? <p className="storefront-browse-detail__description">{record.description}</p> : null}
            <span className="storefront-browse-detail__count">{record.productCount} {record.productCount === 1 ? "piece" : "pieces"}</span>
          </div>
          {recordImage ? (
            <StorefrontImage
              src={recordImage}
              alt={record.name}
              fallbackLabel={record.name}
              className="storefront-browse-detail__image"
              sizes="(max-width: 760px) 100vw, 47vw"
            />
          ) : null}
        </section>

        <section className="storefront-browse-products" aria-labelledby="browse-products-title">
          <div className="storefront-browse-products__heading">
            <div>
              <p className="storefront-eyebrow">The current edit</p>
              <h2 id="browse-products-title">Pieces in this {browseNoun(kind)}</h2>
            </div>
            <BrowseSortForm basePath={basePath} sort={query.sort} />
          </div>

          {products.length ? (
            <>
              <div className="storefront-product-grid">
                {products.map((product) => (
                  <article className="storefront-product" key={product.id}>
                    <Link className="storefront-product__link" href={`/products/${encodeURIComponent(product.slug)}`}>
                      <StorefrontImage
                        src={product.image?.url ?? null}
                        alt={product.image?.altText || product.name}
                        fallbackLabel={product.name}
                        className="storefront-product__image"
                        sizes="(max-width: 560px) 46vw, (max-width: 900px) 30vw, 22vw"
                      />
                    </Link>
                    <div className="storefront-product__details">
                      <div className="storefront-product__title-row">
                        <Link className="storefront-product__name-link" href={`/products/${encodeURIComponent(product.slug)}`}><span className="storefront-product__name">{product.name}</span></Link>
                        <WishlistButton item={{ id: product.id, slug: product.slug, name: product.name, price: product.price, imageUrl: product.image?.url ?? null, variants: product.variants }} />
                      </div>
                      <span className="storefront-product__price">{formatUsd(product.price)}</span>
                    </div>
                    <ProductCardPurchase productId={product.id} productName={product.name} variants={product.variants} />
                  </article>
                ))}
              </div>
              <CatalogPagination
                basePath={basePath}
                page={pagination.page}
                totalPages={pagination.totalPages}
                hasNextPage={pagination.hasNextPage}
                hasPreviousPage={pagination.hasPreviousPage}
                sort={query.sort}
              />
            </>
          ) : (
            <CatalogMessage
              title="No active pieces in this edit"
              message="There are no active products to display here at the moment."
            />
          )}
        </section>
      </main>
    </BrowseShell>
  );
}

export function CatalogLoading({ title }: { title: string }) {
  return (
    <BrowseShell>
      <main className="storefront-browse-page" aria-busy="true">
        <div className="storefront-browse-heading">
          <p className="storefront-eyebrow">Fabrielle</p>
          <h1>{title}</h1>
          <p>Preparing the current edit…</p>
        </div>
        <div className="storefront-catalog-note" role="status"><p>Loading the catalog…</p></div>
      </main>
    </BrowseShell>
  );
}
