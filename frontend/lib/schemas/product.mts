import { z } from "zod";

import type { ProductStatus, SizeType } from "../../app/generated/prisma/enums";

const PRODUCT_STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const satisfies readonly ProductStatus[];
const PRODUCT_SIZE_TYPES = ["STANDARD", "CUSTOM"] as const satisfies readonly SizeType[];
const PRISMA_INT_MAX = 2_147_483_647;
const DECIMAL_10_2_MAX = 99_999_999.99;

export const productStatusSchema = z.enum(PRODUCT_STATUSES);
export const productSizeTypeSchema = z.enum(PRODUCT_SIZE_TYPES);
export const productIdSchema = z.string().trim().min(1);

const positiveIntegerQuerySchema = (defaultValue: number, maximum: number) =>
  z.preprocess(
    (value) => value === undefined ? String(defaultValue) : value,
    z
      .string()
      .regex(/^[1-9]\d*$/)
      .transform(Number)
      .pipe(z.number().int().min(1).max(maximum)),
  );

export const productListQuerySchema = z
  .strictObject({
    page: positiveIntegerQuerySchema(1, Number.MAX_SAFE_INTEGER),
    limit: positiveIntegerQuerySchema(20, 100),
    search: z.string().trim().max(200).optional(),
    status: productStatusSchema.optional(),
    attention: z.enum(["images", "stock"]).optional(),
    categoryId: productIdSchema.optional(),
    collectionId: productIdSchema.optional(),
    featured: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
    sortBy: z.enum(["createdAt", "updatedAt", "name", "price"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .superRefine(({ page, limit }, ctx) => {
    if (!Number.isSafeInteger((page - 1) * limit)) {
      ctx.addIssue({
        code: "custom",
        path: ["page"],
        message: "The requested page is too large.",
      });
    }
  });

export const productNameSchema = z.string().trim().min(1).max(200);

export const productSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: "Use lowercase letters and numbers separated by single hyphens.",
  });

export const productPriceSchema = z
  .number()
  .finite()
  .min(0)
  .max(DECIMAL_10_2_MAX)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8, {
    message: "Use no more than two decimal places.",
  });

export const collectionIdsSchema = z.array(productIdSchema).superRefine((ids, ctx) => {
  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({
      code: "custom",
      message: "Collection IDs must not contain duplicates.",
    });
  }
});

const stockQuantitySchema = z
  .number()
  .int()
  .min(0)
  .max(PRISMA_INT_MAX);

const productVariantFields = {
  sizeType: productSizeTypeSchema,
  sizeLabel: z.string().trim().min(1).max(50),
  sku: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, {
      message: "SKU may contain letters, numbers, periods, underscores, and hyphens.",
    }),
  priceOverride: productPriceSchema.nullable().optional(),
  stockOnHand: stockQuantitySchema.default(0),
  stockReserved: stockQuantitySchema.default(0),
  isAvailable: z.boolean().default(true),
};

export const createProductVariantSchema = z
  .strictObject(productVariantFields)
  .superRefine((variant, ctx) => {
    if (variant.stockReserved > variant.stockOnHand) {
      ctx.addIssue({
        code: "custom",
        path: ["stockReserved"],
        message: "Reserved stock cannot exceed stock on hand.",
      });
    }
  });

export const updateProductVariantSchema = z
  .strictObject({
    sizeType: productSizeTypeSchema.optional(),
    sizeLabel: productVariantFields.sizeLabel.optional(),
    sku: productVariantFields.sku.optional(),
    priceOverride: productPriceSchema.nullable().optional(),
    stockOnHand: stockQuantitySchema.optional(),
    stockReserved: stockQuantitySchema.optional(),
    isAvailable: z.boolean().optional(),
  })
  .superRefine((variant, ctx) => {
    if (Object.values(variant).every((value) => value === undefined)) {
      ctx.addIssue({
        code: "custom",
        message: "At least one variant field must be provided.",
      });
    }

    if (
      variant.stockOnHand !== undefined &&
      variant.stockReserved !== undefined &&
      variant.stockReserved > variant.stockOnHand
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["stockReserved"],
        message: "Reserved stock cannot exceed stock on hand.",
      });
    }
  });

const productImageUrlSchema = z
  .string()
  .url()
  .refine((url) => /^https?:\/\//i.test(url), {
    message: "Image URL must use HTTP or HTTPS.",
  });
const productImageAltTextSchema = z.string().trim().max(500).nullable();
const productImageSortOrderSchema = z
  .number()
  .int()
  .min(0)
  .max(PRISMA_INT_MAX);

export const productImageSchema = z.strictObject({
  url: productImageUrlSchema,
  altText: productImageAltTextSchema.optional(),
  sortOrder: productImageSortOrderSchema.default(0),
  isPrimary: z.boolean().default(false),
});

export const updateProductImageSchema = z
  .strictObject({
    url: productImageUrlSchema.optional(),
    altText: productImageAltTextSchema.optional(),
    sortOrder: productImageSortOrderSchema.optional(),
    isPrimary: z.boolean().optional(),
  })
  .superRefine((image, ctx) => {
    if (Object.values(image).every((value) => value === undefined)) {
      ctx.addIssue({
        code: "custom",
        message: "At least one image field must be provided.",
      });
    }
  });

const createProductImagesSchema = z.array(productImageSchema).superRefine((images, ctx) => {
  const primaryIndexes = images.flatMap((image, index) =>
    image.isPrimary ? [index] : [],
  );

  for (const index of primaryIndexes.slice(1)) {
    ctx.addIssue({
      code: "custom",
      path: [index, "isPrimary"],
      message: "A product can have at most one primary image.",
    });
  }
});

const createProductFields = {
  name: productNameSchema,
  slug: productSlugSchema,
  description: z.string().trim().max(10_000).nullable().optional(),
  shortDescription: z.string().trim().max(500).nullable().optional(),
  price: productPriceSchema,
  compareAtPrice: productPriceSchema.nullable().optional(),
  status: productStatusSchema.default("DRAFT"),
  isFeatured: z.boolean().default(false),
  categoryId: productIdSchema.nullable().optional(),
  collectionIds: collectionIdsSchema.default([]),
  seoTitle: z.string().trim().min(1).max(70).nullable().optional(),
  seoDescription: z.string().trim().min(1).max(160).nullable().optional(),
};

export const createProductSchema = z
  .strictObject({
    ...createProductFields,
    variants: z.array(createProductVariantSchema).default([]),
    images: createProductImagesSchema.default([]),
  })
  .superRefine((product, ctx) => {
    if (
      product.compareAtPrice !== undefined &&
      product.compareAtPrice !== null &&
      product.compareAtPrice <= product.price
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["compareAtPrice"],
        message: "Compare-at price must be greater than selling price.",
      });
    }
  });

export const updateProductSchema = z
  .strictObject({
    name: createProductFields.name.optional(),
    slug: createProductFields.slug.optional(),
    description: createProductFields.description,
    shortDescription: createProductFields.shortDescription,
    price: productPriceSchema.optional(),
    compareAtPrice: productPriceSchema.nullable().optional(),
    status: productStatusSchema.optional(),
    isFeatured: z.boolean().optional(),
    categoryId: productIdSchema.nullable().optional(),
    collectionIds: collectionIdsSchema.optional(),
    seoTitle: createProductFields.seoTitle,
    seoDescription: createProductFields.seoDescription,
  })
  .superRefine((product, ctx) => {
    if (Object.values(product).every((value) => value === undefined)) {
      ctx.addIssue({
        code: "custom",
        message: "At least one product field must be provided.",
      });
    }

    if (
      product.price !== undefined &&
      product.compareAtPrice !== undefined &&
      product.compareAtPrice !== null &&
      product.compareAtPrice <= product.price
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["compareAtPrice"],
        message: "Compare-at price must be greater than selling price.",
      });
    }
  });

export type ProductStatusInput = z.infer<typeof productStatusSchema>;
export type ProductSizeTypeInput = z.infer<typeof productSizeTypeSchema>;
export type ProductListQuery = z.infer<typeof productListQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateProductVariantInput = z.infer<typeof createProductVariantSchema>;
export type UpdateProductVariantInput = z.infer<typeof updateProductVariantSchema>;
export type ProductImageInput = z.infer<typeof productImageSchema>;
export type UpdateProductImageInput = z.infer<typeof updateProductImageSchema>;
