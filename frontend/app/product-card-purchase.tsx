"use client";

import { useState } from "react";
import Link from "next/link";

import type { NewShoppingBagItem } from "@/lib/shopping-bag.mts";
import { useShoppingBag } from "@/app/shopping-bag-provider";

export type CardVariant = {
  id: string;
  sizeType: "STANDARD" | "CUSTOM";
  sizeLabel: string;
  available: boolean;
};

function sizeOrder(variant: CardVariant) {
  if (variant.sizeType !== "STANDARD") return 10;
  const normalized = variant.sizeLabel.trim().toLowerCase();
  if (normalized === "s" || normalized === "small") return 0;
  if (normalized === "m" || normalized === "medium") return 1;
  if (normalized === "l" || normalized === "large") return 2;
  return 3;
}

function displaySize(variant: CardVariant) {
  if (variant.sizeType !== "STANDARD") return variant.sizeLabel;
  const normalized = variant.sizeLabel.trim().toLowerCase();
  if (normalized === "small") return "S";
  if (normalized === "medium") return "M";
  if (normalized === "large") return "L";
  return variant.sizeLabel;
}

export default function ProductCardPurchase({ productId, productName, variants, quickAdd = false }: {
  productId: string;
  productName: string;
  variants: CardVariant[];
  quickAdd?: boolean;
}) {
  const availableVariants = variants.filter((variant) => variant.available).sort((left, right) => sizeOrder(left) - sizeOrder(right));
  const [variantId, setVariantId] = useState(availableVariants.length === 1 ? availableVariants[0]!.id : "");
  const [quantity, setQuantity] = useState(1);
  const [pendingVariantId, setPendingVariantId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const { addItem, ready } = useShoppingBag();

  async function addToBag(selectedVariantId = variantId) {
    if (!selectedVariantId || pendingVariantId || !ready) return;
    setPendingVariantId(selectedVariantId);
    setMessage(null);
    try {
      const response = await fetch("/api/bag/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, variantId: selectedVariantId }),
      });
      if (!response.ok) {
        setMessage({ kind: "error", text: response.status === 409 ? "That size just sold out." : "Could not add this piece. Try again." });
        return;
      }
      const result = await response.json() as {
        item?: NewShoppingBagItem;
        productActive?: boolean;
        variantAvailable?: boolean;
      };
      if (!result.item) {
        setMessage({ kind: "error", text: "Could not add this piece. Try again." });
        return;
      }
      const addResult = addItem({ ...result.item, quantity: quickAdd ? 1 : quantity }, {
        productActive: result.productActive === true,
        variantAvailable: result.variantAvailable === true,
      });
      if (!addResult.ok) {
        setMessage({ kind: "error", text: addResult.reason === "quantity-limit" ? "That quantity exceeds the bag limit." : "Could not add this piece." });
        return;
      }
      setMessage({ kind: "success", text: "Added to your bag." });
      if (quickAdd) window.dispatchEvent(new Event("fabrielle:open-bag-drawer"));
    } catch {
      setMessage({ kind: "error", text: "Could not add this piece. Try again." });
    } finally {
      setPendingVariantId(null);
    }
  }

  return (
    <div className={`storefront-card-purchase${quickAdd ? " storefront-card-purchase--quick" : ""}`} onClick={(event) => event.stopPropagation()}>
      {quickAdd && availableVariants.length ? (
        <div className="storefront-card-purchase__quick-sizes" role="group" aria-label={`Quick add size for ${productName}`}>
          {availableVariants.map((variant) => (
            <button
              type="button"
              className="storefront-card-purchase__quick-size"
              key={variant.id}
              aria-label={`Add ${productName}, size ${variant.sizeLabel}${variant.sizeType === "CUSTOM" ? ", custom sizing" : ""} to bag`}
              disabled={!ready || pendingVariantId !== null}
              onClick={() => void addToBag(variant.id)}
            >
              {pendingVariantId === variant.id ? "…" : displaySize(variant)}
            </button>
          ))}
        </div>
      ) : quickAdd ? (
        <p className="storefront-card-purchase__sold-out">Sold out</p>
      ) : availableVariants.length ? (
        <label className="storefront-card-purchase__size">
          <span className="storefront-card-purchase__label">Size</span>
          <select aria-label={`Size for ${productName}`} value={variantId} onChange={(event) => { setVariantId(event.target.value); setMessage(null); }}>
            {availableVariants.length !== 1 ? <option value="">Choose</option> : null}
            {availableVariants.map((variant) => <option value={variant.id} key={variant.id}>{displaySize(variant)}{variant.sizeType === "CUSTOM" ? " · Custom" : ""}</option>)}
          </select>
        </label>
      ) : <p className="storefront-card-purchase__sold-out">Sold out</p>}
      {!quickAdd && availableVariants.length ? <>
        <label className="storefront-card-purchase__quantity">
          <span className="storefront-card-purchase__label">Qty</span>
          <input aria-label={`Quantity for ${productName}`} type="number" min={1} max={99} value={quantity} onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isInteger(next) && next >= 1 && next <= 99) setQuantity(next);
          }} />
        </label>
        <button type="button" disabled={!ready || !variantId || pendingVariantId !== null} onClick={() => void addToBag()}>
          {pendingVariantId ? "Adding…" : "Add to bag"}
        </button>
      </> : null}
      {message ? <p className={`storefront-card-purchase__message is-${message.kind}`} role={message.kind === "error" ? "alert" : "status"}>
        {message.text}{message.kind === "success" ? <> <Link href="/bag">View bag</Link></> : null}
      </p> : null}
    </div>
  );
}
