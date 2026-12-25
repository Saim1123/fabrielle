import { z } from "zod";

export const WISHLIST_STORAGE_KEY = "fabrielle-wishlist:v1";
const wishlistItemSchema = z.strictObject({
  id: z.string().min(1).max(191),
  slug: z.string().min(1).max(191),
  name: z.string().trim().min(1).max(200),
  price: z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/),
  imageUrl: z.string().trim().min(1).max(2048).refine((value) => /^https?:\/\//i.test(value) || (value.startsWith("/") && !value.startsWith("//"))).nullable(),
  variants: z.array(z.strictObject({
    id: z.string().min(1).max(191),
    sizeType: z.enum(["STANDARD", "CUSTOM"]),
    sizeLabel: z.string().trim().min(1).max(50),
    available: z.boolean(),
  })).max(100),
});

export type WishlistItem = z.infer<typeof wishlistItemSchema>;
const wishlistEnvelopeSchema = z.strictObject({ version: z.literal(1), items: z.array(z.unknown()) });

export function restoreWishlist(value: string | null): WishlistItem[] {
  if (!value) return [];
  try {
    const envelope = wishlistEnvelopeSchema.safeParse(JSON.parse(value));
    if (!envelope.success) return [];
    const items: WishlistItem[] = [];
    for (const candidate of envelope.data.items.slice(0, 100)) {
      const parsed = wishlistItemSchema.safeParse(candidate);
      if (parsed.success && !items.some((item) => item.id === parsed.data.id)) items.push(parsed.data);
    }
    return items;
  } catch {
    return [];
  }
}

export function serializeWishlist(items: WishlistItem[]): string {
  return JSON.stringify({ version: 1, items });
}

export function toggleWishlistItem(items: WishlistItem[], candidate: WishlistItem): WishlistItem[] {
  const parsed = wishlistItemSchema.safeParse(candidate);
  if (!parsed.success) return items;
  return items.some((item) => item.id === parsed.data.id)
    ? items.filter((item) => item.id !== parsed.data.id)
    : [...items, parsed.data].slice(-100);
}

export function removeWishlistItem(items: WishlistItem[], id: string): WishlistItem[] {
  return items.filter((item) => item.id !== id);
}
