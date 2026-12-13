import { z } from "zod";

export const SHOPPING_BAG_STORAGE_KEY = "fabrielle-shopping-bag:v1";
export const SHOPPING_BAG_STORAGE_VERSION = 1;
export const MAX_BAG_QUANTITY = 99;
export const MAX_BAG_LINES = 100;

const priceSnapshotSchema = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/)
  .refine((value) => Number(value) <= 99_999_999.99);

const bagItemSchema = z.strictObject({
  productId: z.string().min(1).max(191),
  variantId: z.string().min(1).max(191),
  productName: z.string().trim().min(1).max(200),
  sizeType: z.enum(["STANDARD", "CUSTOM"]),
  sizeLabel: z.string().trim().min(1).max(50),
  productImage: z.string().url().refine((value) => /^https?:\/\//i.test(value)).nullable(),
  // Display snapshot only. A future checkout must re-read price from the server.
  unitPrice: priceSnapshotSchema,
  quantity: z.number().int().min(1).max(MAX_BAG_QUANTITY),
});

const storageEnvelopeSchema = z.strictObject({
  version: z.literal(SHOPPING_BAG_STORAGE_VERSION),
  items: z.array(z.unknown()),
});

export type ShoppingBagItem = z.infer<typeof bagItemSchema>;
export type NewShoppingBagItem = Omit<ShoppingBagItem, "quantity"> & { quantity?: number };
export type BagValidation = { productActive: boolean; variantAvailable: boolean };

export type AddShoppingBagResult =
  | { ok: true; items: ShoppingBagItem[]; kind: "added" | "increased" }
  | {
      ok: false;
      items: ShoppingBagItem[];
      reason: "inactive-product" | "unavailable-variant" | "invalid-item" | "quantity-limit" | "line-limit";
    };

function decimalStringToCents(value: string): number {
  const [whole = "0", fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function validateBagQuantity(value: number): value is number {
  return Number.isSafeInteger(value) && value >= 1 && value <= MAX_BAG_QUANTITY;
}

export function addShoppingBagItem(
  currentItems: ShoppingBagItem[],
  input: NewShoppingBagItem,
  validation: BagValidation,
): AddShoppingBagResult {
  if (!validation.productActive) return { ok: false, items: currentItems, reason: "inactive-product" };
  if (!validation.variantAvailable) return { ok: false, items: currentItems, reason: "unavailable-variant" };

  const parsed = bagItemSchema.safeParse({ ...input, quantity: input.quantity ?? 1 });
  if (!parsed.success) return { ok: false, items: currentItems, reason: "invalid-item" };

  const existingIndex = currentItems.findIndex((item) => item.variantId === parsed.data.variantId);
  if (existingIndex >= 0) {
    const existing = currentItems[existingIndex]!;
    const quantity = existing.quantity + parsed.data.quantity;
    if (!validateBagQuantity(quantity)) {
      return { ok: false, items: currentItems, reason: "quantity-limit" };
    }

    const items = currentItems.slice();
    items[existingIndex] = { ...parsed.data, quantity };
    return { ok: true, items, kind: "increased" };
  }

  if (currentItems.length >= MAX_BAG_LINES) {
    return { ok: false, items: currentItems, reason: "line-limit" };
  }
  return { ok: true, items: [...currentItems, parsed.data], kind: "added" };
}

export function setShoppingBagQuantity(
  items: ShoppingBagItem[],
  variantId: string,
  quantity: number,
): ShoppingBagItem[] {
  if (!validateBagQuantity(quantity)) return items;
  return items.map((item) => item.variantId === variantId ? { ...item, quantity } : item);
}

export function removeShoppingBagItem(items: ShoppingBagItem[], variantId: string): ShoppingBagItem[] {
  return items.filter((item) => item.variantId !== variantId);
}

export function clearShoppingBag(): ShoppingBagItem[] {
  return [];
}

export function calculateShoppingBagSubtotalCents(items: ShoppingBagItem[]): number {
  return items.reduce((subtotal, item) => subtotal + decimalStringToCents(item.unitPrice) * item.quantity, 0);
}

export function calculateShoppingBagLineCents(item: ShoppingBagItem): number {
  return decimalStringToCents(item.unitPrice) * item.quantity;
}

export function shoppingBagCentsToDecimal(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return `${whole}.${fraction}`;
}

export function serializeShoppingBag(items: ShoppingBagItem[]): string {
  return JSON.stringify({ version: SHOPPING_BAG_STORAGE_VERSION, items });
}

export function restoreShoppingBag(value: string | null): ShoppingBagItem[] {
  if (!value) return [];
  try {
    const parsedJson: unknown = JSON.parse(value);
    const envelope = storageEnvelopeSchema.safeParse(parsedJson);
    if (!envelope.success) return [];

    const restored: ShoppingBagItem[] = [];
    for (const candidate of envelope.data.items.slice(0, MAX_BAG_LINES)) {
      const parsedItem = bagItemSchema.safeParse(candidate);
      if (!parsedItem.success) continue;
      const duplicate = restored.findIndex((item) => item.variantId === parsedItem.data.variantId);
      if (duplicate < 0) {
        restored.push(parsedItem.data);
        continue;
      }
      const quantity = Math.min(
        MAX_BAG_QUANTITY,
        restored[duplicate]!.quantity + parsedItem.data.quantity,
      );
      restored[duplicate] = { ...parsedItem.data, quantity };
    }
    return restored;
  } catch {
    return [];
  }
}
