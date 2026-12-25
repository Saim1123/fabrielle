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

export default function ProductCardPurchase({ productId, productName, variants }: {
  productId: string;
  productName: string;
  variants: CardVariant[];
}) {
  const availableVariants = variants.filter((variant) => variant.available);
  const [variantId, setVariantId] = useState(availableVariants.length === 1 ? availableVariants[0]!.id : "");
  const [quantity, setQuantity] = useState(1);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const { addItem, ready } = useShoppingBag();

  async function addToBag() {
    if (!variantId || pending || !ready) return;
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/bag/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, variantId }),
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
      const addResult = addItem({ ...result.item, quantity }, {
        productActive: result.productActive === true,
        variantAvailable: result.variantAvailable === true,
      });
      if (!addResult.ok) {
        setMessage({ kind: "error", text: addResult.reason === "quantity-limit" ? "That quantity exceeds the bag limit." : "Could not add this piece." });
        return;
      }
      setMessage({ kind: "success", text: "Added to your bag." });
    } catch {
      setMessage({ kind: "error", text: "Could not add this piece. Try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="storefront-card-purchase" onClick={(event) => event.stopPropagation()}>
      {availableVariants.length ? (
        <label className="storefront-card-purchase__size">
          <span className="storefront-card-purchase__label">Size</span>
          <select aria-label={`Size for ${productName}`} value={variantId} onChange={(event) => { setVariantId(event.target.value); setMessage(null); }}>
            {availableVariants.length !== 1 ? <option value="">Choose</option> : null}
            {availableVariants.map((variant) => <option value={variant.id} key={variant.id}>{variant.sizeLabel}{variant.sizeType === "CUSTOM" ? " · Custom" : ""}</option>)}
          </select>
        </label>
      ) : <p className="storefront-card-purchase__sold-out">Sold out</p>}
      <label className="storefront-card-purchase__quantity">
        <span className="storefront-card-purchase__label">Qty</span>
        <input aria-label={`Quantity for ${productName}`} type="number" min={1} max={99} value={quantity} onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isInteger(next) && next >= 1 && next <= 99) setQuantity(next);
        }} />
      </label>
      <button type="button" disabled={!ready || !variantId || pending} onClick={() => void addToBag()}>
        {pending ? "Adding…" : "Add to bag"}
      </button>
      {message ? <p className={`storefront-card-purchase__message is-${message.kind}`} role={message.kind === "error" ? "alert" : "status"}>
        {message.text}{message.kind === "success" ? <> <Link href="/bag">View bag</Link></> : null}
      </p> : null}
    </div>
  );
}
