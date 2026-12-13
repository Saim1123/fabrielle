import { z } from "zod";

export const categoryIdSchema = z.string().trim().min(1);

export const categoryNameSchema = z.string().trim().min(1).max(200);

export const categorySlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: "Use lowercase letters and numbers separated by single hyphens.",
  });

const categoryDescriptionSchema = z.string().trim().max(10_000).nullable();
const categoryImageUrlSchema = z
  .string()
  .url()
  .refine((url) => /^https?:\/\//i.test(url), {
    message: "Image URL must use HTTP or HTTPS.",
  })
  .nullable();

export const createCategorySchema = z.strictObject({
  name: categoryNameSchema,
  slug: categorySlugSchema,
  description: categoryDescriptionSchema.optional(),
  imageUrl: categoryImageUrlSchema.optional(),
  isActive: z.boolean().default(true),
});

export const updateCategorySchema = z
  .strictObject({
    name: categoryNameSchema.optional(),
    slug: categorySlugSchema.optional(),
    description: categoryDescriptionSchema.optional(),
    imageUrl: categoryImageUrlSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine((category, context) => {
    if (Object.values(category).every((value) => value === undefined)) {
      context.addIssue({
        code: "custom",
        message: "At least one category field must be provided.",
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

export const categoryListQuerySchema = z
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

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CategoryListQuery = z.infer<typeof categoryListQuerySchema>;
