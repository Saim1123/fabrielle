import { z } from "zod";

export const collectionIdSchema = z.string().trim().min(1);

export const collectionNameSchema = z.string().trim().min(1).max(200);

export const collectionSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: "Use lowercase letters and numbers separated by single hyphens.",
  });

const collectionDescriptionSchema = z.string().trim().max(10_000).nullable();
const collectionImageUrlSchema = z
  .string()
  .url()
  .refine((url) => /^https?:\/\//i.test(url), {
    message: "Image URL must use HTTP or HTTPS.",
  })
  .nullable();

export const createCollectionSchema = z.strictObject({
  name: collectionNameSchema,
  slug: collectionSlugSchema,
  description: collectionDescriptionSchema.optional(),
  imageUrl: collectionImageUrlSchema.optional(),
  isActive: z.boolean().default(true),
});

export const updateCollectionSchema = z
  .strictObject({
    name: collectionNameSchema.optional(),
    slug: collectionSlugSchema.optional(),
    description: collectionDescriptionSchema.optional(),
    imageUrl: collectionImageUrlSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine((collection, context) => {
    if (Object.values(collection).every((value) => value === undefined)) {
      context.addIssue({
        code: "custom",
        message: "At least one collection field must be provided.",
      });
    }
  });

const positiveIntegerQuerySchema = (defaultValue: number, maximum: number) =>
  z.preprocess(
    (value) => (value === undefined ? String(defaultValue) : value),
    z
      .string()
      .regex(/^[1-9]\d*$/)
      .transform(Number)
      .pipe(z.number().int().min(1).max(maximum)),
  );

export const collectionListQuerySchema = z
  .strictObject({
    page: positiveIntegerQuerySchema(1, Number.MAX_SAFE_INTEGER),
    limit: positiveIntegerQuerySchema(20, 100),
    search: z.string().trim().max(200).optional(),
    isActive: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  })
  .superRefine(({ page, limit }, context) => {
    if (!Number.isSafeInteger((page - 1) * limit)) {
      context.addIssue({
        code: "custom",
        path: ["page"],
        message: "The requested page is too large.",
      });
    }
  });

export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;
export type UpdateCollectionInput = z.infer<typeof updateCollectionSchema>;
export type CollectionListQuery = z.infer<typeof collectionListQuerySchema>;
