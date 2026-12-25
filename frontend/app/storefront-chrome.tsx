"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Image from "next/image";
import { MenuIcon, XIcon } from "lucide-react";

import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatUsd } from "@/lib/currency.mts";
import { useShoppingBag } from "./shopping-bag-provider";
import { AccountIcon, BagIcon, HeartIcon } from "./storefront-icons";
import { useWishlist } from "./wishlist-provider";

export function StorefrontAnnouncement() {
  return (
    <div className="storefront-announcement">
      <p>A considered wardrobe for the moments that matter</p>
    </div>
  );
}

export function StorefrontHeader({ showOccasions = true }: { showOccasions?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const { items, count, subtotalCents, ready } = useShoppingBag();
  const wishlist = useWishlist();

  useEffect(() => {
    const updateHeader = () => setScrolled(window.scrollY > 24);
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });
    return () => window.removeEventListener("scroll", updateHeader);
  }, []);

  return (
    <header className={`storefront-header${scrolled ? " is-scrolled" : ""}`}>
      <div className="storefront-header__inner">
        <nav className="storefront-main-nav" aria-label="Main navigation">
          <Link href="/collections">Shop</Link>
          {showOccasions ? <Link href="/#occasions">By occasion</Link> : null}
          <Link href="/#about">About</Link>
        </nav>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger className="storefront-mobile-menu" aria-label="Open navigation menu">
            <MenuIcon aria-hidden="true" />
          </SheetTrigger>
          <SheetContent side="left" showCloseButton={false} className="storefront-mobile-drawer">
            <div className="storefront-mobile-drawer__head">
              <SheetTitle className="storefront-wordmark">Fabrielle</SheetTitle>
              <button className="storefront-mobile-drawer__close" type="button" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)}><XIcon /></button>
            </div>
            <nav aria-label="Mobile navigation">
              <Link href="/collections" onClick={() => setMenuOpen(false)}>Shop</Link>
              {showOccasions ? <Link href="/#occasions" onClick={() => setMenuOpen(false)}>By occasion</Link> : null}
              <Link href="/#about" onClick={() => setMenuOpen(false)}>About</Link>
              <Link href="/account" onClick={() => setMenuOpen(false)}>Account</Link>
              <Link href="/wishlist" onClick={() => setMenuOpen(false)}>Wishlist{wishlist.items.length ? ` (${wishlist.items.length})` : ""}</Link>
              <Link href="/bag" onClick={() => setMenuOpen(false)}>Shopping bag</Link>
            </nav>
          </SheetContent>
        </Sheet>

        <Link className="storefront-wordmark" href="/" aria-label="Fabrielle home">Fabrielle</Link>

        <nav className="storefront-utilities" aria-label="Account, wishlist and shopping bag">
          <Link aria-label="Account" className="storefront-utility-icon" href="/account" title="Account"><AccountIcon /></Link>
          <Link aria-label={`Wishlist${wishlist.items.length ? `, ${wishlist.items.length} saved` : ""}`} className="storefront-utility-icon storefront-wishlist-link" href="/wishlist" title="Wishlist">
            <HeartIcon />{wishlist.items.length ? <span className="storefront-bag-link__count">{wishlist.items.length}</span> : null}
          </Link>
          <Sheet open={bagOpen} onOpenChange={setBagOpen}>
            <SheetTrigger className="storefront-utility-icon storefront-bag-trigger" aria-label={`Shopping bag${count ? `, ${count} items` : ""}`} title="Shopping bag">
              <BagIcon />{count ? <span className="storefront-bag-link__count">{count}</span> : null}
            </SheetTrigger>
            <SheetContent side="right" className="storefront-bag-drawer">
              <div className="storefront-bag-drawer__heading">
                <SheetTitle>Shopping bag <span>({count})</span></SheetTitle>
                <SheetDescription>Your selected pieces.</SheetDescription>
              </div>
              {!ready ? <p className="storefront-bag-drawer__empty">Loading your bag…</p> : items.length ? (
                <div className="storefront-bag-drawer__items">
                  {items.map((item) => (
                    <div className="storefront-bag-drawer__item" key={item.variantId}>
                      <div className="storefront-bag-drawer__image">
                        {item.productImage ? <Image src={item.productImage} alt="" fill sizes="72px" unoptimized /> : null}
                      </div>
                      <div><p>{item.productName}</p><span>{item.sizeLabel} · Qty {item.quantity}</span></div>
                      <strong>{formatUsd(Number(item.unitPrice) * item.quantity)}</strong>
                    </div>
                  ))}
                  <div className="storefront-bag-drawer__subtotal"><span>Subtotal</span><strong>{formatUsd(subtotalCents / 100)}</strong></div>
                </div>
              ) : <p className="storefront-bag-drawer__empty">Your bag is empty.</p>}
              <Link className="storefront-bag-drawer__link" href="/bag" onClick={() => setBagOpen(false)}>View shopping bag</Link>
            </SheetContent>
          </Sheet>
        </nav>
      </div>
    </header>
  );
}

export function StorefrontFooter({ showOccasions = true }: { showOccasions?: boolean }) {
  return (
    <footer className="storefront-footer">
      <div className="storefront-footer__brand">
        <Link className="storefront-wordmark" href="/">Fabrielle</Link>
        <p>Pakistani womenswear ready-to-wear.</p>
      </div>
      <nav className="storefront-footer__nav" aria-label="Footer navigation">
        <Link href="/collections">Shop</Link>
        {showOccasions ? <Link href="/#occasions">By occasion</Link> : null}
        <Link href="/#about">About</Link>
        <Link href="/account">Account</Link>
        <Link href="/wishlist">Wishlist</Link>
        <Link href="/bag">Shopping bag</Link>
      </nav>
      <p className="storefront-footer__copyright">© Fabrielle</p>
    </footer>
  );
}
