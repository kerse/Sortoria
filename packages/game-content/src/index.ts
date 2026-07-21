export { canonicalize, contentChecksum } from "./serialization.js";
export {
  assetDefinitionSchema,
  cardDefinitionSchema,
  categoryDefinitionSchema,
  contentBundleSchema,
  contentManifestSchema,
  editorialDocumentSchema,
  levelDefinitionSchema,
  packDefinitionSchema,
  shippedContentSchema,
  visualSchema,
} from "./schema.js";
export { validateContent } from "./validator.js";
export type {
  ContentBundle,
  ContentIssue,
  ContentValidationResult,
  EditorialDocument,
  ShippedContent,
} from "./validator.js";

/** Marker retained for foundation diagnostics. */
export type ContentFoundation = Readonly<{
  contract: import("@sortoria/game-contracts").FoundationContract;
  validation: "zod-v1";
}>;
