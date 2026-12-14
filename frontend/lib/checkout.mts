import { z } from "zod";

import {
  calculateShoppingBagLineCents,
  calculateShoppingBagSubtotalCents,
  type ShoppingBagItem,
} from "./shopping-bag.mts";

export const CHECKOUT_INFORMATION_STORAGE_KEY = "fabrielle-checkout-information:v1";
export const CHECKOUT_INFORMATION_STORAGE_VERSION = 1;
export const CHECKOUT_REVIEW_LINKS = {
  editInformation: "/checkout",
  editBag: "/bag",
} as const;
export const CHECKOUT_PAYMENT_SETUP_AVAILABLE = false;

const phoneSchema = z
  .string()
  .trim()
  .min(7, "Enter a valid phone number.")
  .max(25, "Enter a valid phone number.")
  .refine((value) => {
    const compact = value.replace(/[\s().-]/g, "");
    const digits = compact.replace(/\D/g, "");
    return /^\+?\d+$/.test(compact) && digits.length >= 7 && digits.length <= 15;
  }, "Use 7–15 digits; an international country code is supported.");

export const checkoutInformationSchema = z.strictObject({
  fullName: z.string().trim().min(1, "Enter your full name.").max(120, "Name is too long."),
  email: z.string().trim().email("Enter a valid email address.").max(254, "Email address is too long."),
  phone: phoneSchema,
  country: z.string().trim().min(2, "Enter your country or region.").max(100, "Country is too long."),
  stateProvince: z.string().trim().min(1, "Enter your state or province.").max(100, "State or province is too long."),
  city: z.string().trim().min(1, "Enter your city.").max(100, "City is too long."),
  streetAddress: z.string().trim().min(2, "Enter your street address.").max(250, "Street address is too long."),
  postalCode: z.string().trim().max(32, "Postal code is too long."),
  deliveryInstructions: z.string().trim().max(500, "Instructions must be 500 characters or fewer."),
});

const checkoutDraftSchema = z.strictObject({
  fullName: z.string().max(120),
  email: z.string().max(254),
  phone: z.string().max(25),
  country: z.string().max(100),
  stateProvince: z.string().max(100),
  city: z.string().max(100),
  streetAddress: z.string().max(250),
  postalCode: z.string().max(32),
  deliveryInstructions: z.string().max(500),
});

const checkoutStorageEnvelopeSchema = z.strictObject({
  version: z.literal(CHECKOUT_INFORMATION_STORAGE_VERSION),
  information: checkoutDraftSchema,
});

export type CheckoutInformation = z.infer<typeof checkoutInformationSchema>;
export type CheckoutInformationDraft = z.infer<typeof checkoutDraftSchema>;
export type CheckoutInformationErrors = Partial<Record<keyof CheckoutInformation, string>>;

export const EMPTY_CHECKOUT_INFORMATION: CheckoutInformationDraft = {
  fullName: "",
  email: "",
  phone: "",
  country: "",
  stateProvince: "",
  city: "",
  streetAddress: "",
  postalCode: "",
  deliveryInstructions: "",
};

export type CheckoutValidationResult =
  | { success: true; data: CheckoutInformation }
  | { success: false; errors: CheckoutInformationErrors };

export function validateCheckoutInformation(value: CheckoutInformationDraft): CheckoutValidationResult {
  const parsed = checkoutInformationSchema.safeParse(value);
  if (parsed.success) return { success: true, data: parsed.data };

  const errors: CheckoutInformationErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof CheckoutInformation | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return { success: false, errors };
}

export function serializeCheckoutInformation(information: CheckoutInformationDraft): string {
  return JSON.stringify({
    version: CHECKOUT_INFORMATION_STORAGE_VERSION,
    information,
  });
}

export function restoreCheckoutInformation(value: string | null): CheckoutInformationDraft {
  if (!value) return EMPTY_CHECKOUT_INFORMATION;
  try {
    const envelope = checkoutStorageEnvelopeSchema.safeParse(JSON.parse(value));
    return envelope.success ? envelope.data.information : EMPTY_CHECKOUT_INFORMATION;
  } catch {
    return EMPTY_CHECKOUT_INFORMATION;
  }
}

export type CheckoutSummaryLine = {
  variantId: string;
  productName: string;
  sizeType: ShoppingBagItem["sizeType"];
  sizeLabel: string;
  productImage: string | null;
  unitPrice: string;
  quantity: number;
  lineSubtotalCents: number;
};

export type CheckoutSummary = {
  lines: CheckoutSummaryLine[];
  itemCount: number;
  subtotalCents: number;
};

export function buildCheckoutSummary(items: ShoppingBagItem[]): CheckoutSummary {
  return {
    lines: items.map((item) => ({
      variantId: item.variantId,
      productName: item.productName,
      sizeType: item.sizeType,
      sizeLabel: item.sizeLabel,
      productImage: item.productImage,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineSubtotalCents: calculateShoppingBagLineCents(item),
    })),
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotalCents: calculateShoppingBagSubtotalCents(items),
  };
}

export function shouldRedirectEmptyCheckout(ready: boolean, itemCount: number): boolean {
  return ready && itemCount === 0;
}

export function getCheckoutReviewRedirect(
  informationReady: boolean,
  bagReady: boolean,
  itemCount: number,
  information: CheckoutInformationDraft,
): "/bag" | "/checkout" | null {
  if (!informationReady || !bagReady) return null;
  if (itemCount === 0) return CHECKOUT_REVIEW_LINKS.editBag;
  return validateCheckoutInformation(information).success
    ? null
    : CHECKOUT_REVIEW_LINKS.editInformation;
}
