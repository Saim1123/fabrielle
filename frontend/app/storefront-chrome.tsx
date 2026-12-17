import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";

import { AccountIcon, SearchIcon } from "./storefront-icons";
import ShoppingBagLink from "./shopping-bag-link";

export function StorefrontAnnouncement() {
  return (
    <div className="storefront-announcement">
      <p>A considered wardrobe for the moments that matter</p>
    </div>
  );
}

export function StorefrontHeader() {
  return (
    <header className="storefront-header">
      <div className="storefront-header__inner">
        <details className="storefront-mobile-menu">
          <summary aria-label="Open navigation menu">
            <span className="storefront-menu-mark" aria-hidden="true"><i /><i /></span>
            <span>Menu</span>
          </summary>
          <nav className="storefront-mobile-menu__panel" aria-label="Mobile navigation">
            <Link href="/collections">Shop</Link>
            <Link href="/categories">By Occasion</Link>
            <Link href="/#about">About</Link>
            <Link href="/search">Search</Link>
            <Link href="/account">Account</Link>
            <ShoppingBagLink mobile />
          </nav>
        </details>

        <Link className="storefront-wordmark" href="/" aria-label="Fabrielle home">Fabrielle</Link>

        <nav className="storefront-main-nav" aria-label="Main navigation">
          <Link href="/collections">Shop</Link>
          <Link href="/categories">By Occasion</Link>
          <Link href="/#about">About</Link>
        </nav>

        <nav className="storefront-utilities" aria-label="Your account and bag">
          <Link aria-label="Search" className="storefront-utility-icon" href="/search" title="Search">
            <SearchIcon />
          </Link>
          <Link aria-label="Account" className="storefront-utility-icon" href="/account" title="Account">
            <AccountIcon />
          </Link>
          <ShoppingBagLink />
        </nav>
      </div>
    </header>
  );
}

export function StorefrontFooter() {
  return (
    <footer className="storefront-footer">
      <div className="storefront-footer__brand">
        <Link className="storefront-wordmark" href="/">Fabrielle</Link>
        <p>Pakistani ready-to-wear, for the moments that matter.</p>
      </div>
      <nav className="storefront-footer__nav" aria-label="Footer navigation">
        <Link href="/collections">Shop</Link>
        <Link href="/categories">By Occasion</Link>
        <Link href="/#about">About</Link>
        <Link href="/search">Search</Link>
      </nav>
      <Suspense fallback={<p className="storefront-footer__copyright">© Fabrielle</p>}>
        <CopyrightNotice />
      </Suspense>
    </footer>
  );
}

async function CopyrightNotice() {
  await io();
  return <p className="storefront-footer__copyright">© {new Date().getFullYear()} Fabrielle</p>;
}
