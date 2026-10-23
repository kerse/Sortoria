import { MAX_CARDS_PER_LEVEL } from "@sortoria/game-contracts";
import { z } from "zod";
import type { ContentManifest, LevelDefinition } from "@sortoria/game-contracts";

const idSchema = z.string().regex(/^[a-z][a-z0-9_]*$/u, "expected lower_snake_case ID");
const keySchema = z.string().regex(/^[a-z][a-z0-9_.]*$/u, "expected localization key");
const localeSchema = z
  .string()
  .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/u, "unsupported locale format");
const orderSchema = z.number().int().nonnegative();

export const visualSchema = z
  .object({
    kind: z.literal("image"),
    assetId: idSchema,
    shape: z.enum(["rectangle", "circle", "portrait", "flag", "cutout"]),
    focalPoint: z
      .object({ x: z.number().int().min(0).max(10_000), y: z.number().int().min(0).max(10_000) })
      .strict()
      .optional(),
    altKey: keySchema,
  })
  .strict();

export const cardDefinitionSchema = z
  .object({
    id: idSchema,
    titleKey: keySchema,
    shortTitleKey: keySchema.optional(),
    correctCategoryId: idSchema,
    explanationKey: keySchema,
    accessibilityKey: keySchema.optional(),
    visual: visualSchema.optional(),
  })
  .strict();

export const categoryDefinitionSchema = z
  .object({
    id: idSchema,
    titleKey: keySchema,
    order: orderSchema,
    visualTheme: idSchema.optional(),
  })
  .strict();

export const levelDefinitionSchema = z
  .object({
    id: idSchema,
    packId: idSchema,
    order: orderSchema,
    titleKey: keySchema,
    subtitleKey: keySchema.optional(),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
    mode: z.literal("single_category"),
    categories: z.array(categoryDefinitionSchema).min(2).max(5),
    cards: z.array(cardDefinitionSchema).min(1).max(MAX_CARDS_PER_LEVEL),
    completionKey: keySchema,
  })
  .strict();

export const packDefinitionSchema = z
  .object({
    id: idSchema,
    order: orderSchema,
    titleKey: keySchema,
    descriptionKey: keySchema,
    levelIds: z.array(idSchema).min(1),
    accessRule: z.literal("free"),
    artRef: idSchema.optional(),
  })
  .strict();

export const assetDefinitionSchema = z
  .object({
    id: idSchema,
    path: z.string().min(1),
    mediaType: z.enum(["image/png", "image/webp", "image/svg+xml"]),
    width: z.number().int().positive().max(4096),
    height: z.number().int().positive().max(4096),
  })
  .strict();

export const contentManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    contentVersion: z.string().regex(/^\d+\.\d+\.\d+$/u, "expected semantic content version"),
    defaultLocale: localeSchema,
    supportedLocales: z.array(localeSchema).min(1),
    packs: z.array(packDefinitionSchema).min(1),
    assets: z.array(assetDefinitionSchema),
  })
  .strict();

export const shippedContentSchema = z
  .object({
    manifest: contentManifestSchema,
    levels: z.array(levelDefinitionSchema).min(1),
    locales: z.record(localeSchema, z.record(keySchema, z.string().min(1))),
  })
  .strict();

const sourceSchema = z
  .object({
    title: z.string().min(1),
    publisherOrAuthor: z.string().min(1),
    urlOrCitation: z.string().min(1),
    accessedAt: z.iso.date(),
  })
  .strict();

const reviewSchema = z
  .object({
    author: z.string().min(1),
    factChecker: z.string().min(1),
    approver: z.string().min(1),
    status: z.literal("approved"),
    approvedAt: z.iso.datetime({ offset: true }),
  })
  .strict();

const levelEditorialSchema = z
  .object({
    levelId: idSchema,
    claims: z.array(
      z
        .object({
          claimRef: z.string().regex(/^cards\.[a-z][a-z0-9_]*\.answer$/u),
          sources: z.array(sourceSchema).min(1),
          review: reviewSchema,
          notes: z.string(),
        })
        .strict(),
    ),
  })
  .strict();

const assetRightsSchema = z
  .object({
    assetId: idSchema,
    authorOrSource: z.string().min(1),
    licence: z.string().min(1),
    proofRef: z.string().min(1),
    allowedUse: z.string().min(1),
    attribution: z.string(),
    reviewedBy: z.string().min(1),
    approvedAt: z.iso.datetime({ offset: true }),
    sourceSha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/u)
      .optional(),
    scopeSha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/u)
      .optional(),
    proofSha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/u)
      .optional(),
  })
  .strict();

export const editorialDocumentSchema = z
  .object({ levels: z.array(levelEditorialSchema), assetRights: z.array(assetRightsSchema) })
  .strict();

export const contentBundleSchema = z
  .object({ shipped: shippedContentSchema, editorial: editorialDocumentSchema })
  .strict();

export const contractCompatibility: Readonly<{
  manifest: z.ZodType<ContentManifest>;
  level: z.ZodType<LevelDefinition>;
}> = {
  manifest: contentManifestSchema,
  level: levelDefinitionSchema,
};
