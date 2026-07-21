import type { z } from "zod";
import { contentBundleSchema } from "./schema.js";
import { canonicalize, contentChecksum } from "./serialization.js";

export type ContentBundle = z.infer<typeof contentBundleSchema>;
export type ShippedContent = ContentBundle["shipped"];
export type EditorialDocument = ContentBundle["editorial"];

export type ContentIssue = Readonly<{
  code: string;
  path: string;
  message: string;
}>;

export type ContentValidationResult =
  | Readonly<{
      ok: true;
      bundle: ContentBundle;
      canonicalShipped: string;
      checksum: string;
    }>
  | Readonly<{ ok: false; issues: readonly ContentIssue[] }>;

function location(parts: readonly PropertyKey[]): string {
  return parts.reduce<string>((result, part) => {
    if (typeof part === "number") return `${result}[${part}]`;
    return /^[A-Za-z_$][\w$]*$/u.test(String(part))
      ? `${result}.${String(part)}`
      : `${result}[${JSON.stringify(String(part))}]`;
  }, "$" as string);
}

function addIssue(
  issues: ContentIssue[],
  code: string,
  path: readonly PropertyKey[],
  message: string,
): void {
  issues.push({ code, path: location(path), message });
}

function checkUnique(
  issues: ContentIssue[],
  values: readonly string[],
  basePath: readonly PropertyKey[],
  field?: string,
): void {
  const firstIndex = new Map<string, number>();
  values.forEach((value, index) => {
    const previous = firstIndex.get(value);
    if (previous === undefined) firstIndex.set(value, index);
    else
      addIssue(
        issues,
        "duplicate_id",
        field ? [...basePath, index, field] : [...basePath, index],
        `duplicate '${value}', first declared at index ${previous}`,
      );
  });
}

function checkOrder(
  issues: ContentIssue[],
  values: readonly { readonly order: number }[],
  basePath: readonly PropertyKey[],
): void {
  values.forEach(({ order }, index) => {
    if (order !== index)
      addIssue(
        issues,
        "invalid_order",
        [...basePath, index, "order"],
        `expected order ${index}, received ${order}`,
      );
  });
}

function requiredKeys(bundle: ContentBundle): Set<string> {
  const keys = new Set<string>();
  for (const pack of bundle.shipped.manifest.packs) {
    keys.add(pack.titleKey);
    keys.add(pack.descriptionKey);
  }
  for (const level of bundle.shipped.levels) {
    keys.add(level.titleKey);
    if (level.subtitleKey) keys.add(level.subtitleKey);
    keys.add(level.completionKey);
    for (const category of level.categories) keys.add(category.titleKey);
    for (const card of level.cards) {
      keys.add(card.titleKey);
      if (card.shortTitleKey) keys.add(card.shortTitleKey);
      if (card.accessibilityKey) keys.add(card.accessibilityKey);
      keys.add(card.explanationKey);
      if (card.visual) keys.add(card.visual.altKey);
    }
  }
  return keys;
}

function isSafeAssetPath(assetPath: string): boolean {
  return (
    assetPath.startsWith("assets/") &&
    !assetPath.includes("\\") &&
    !assetPath.includes(":") &&
    assetPath.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..")
  );
}

function validateReferences(bundle: ContentBundle, issues: ContentIssue[]): void {
  const { manifest } = bundle.shipped;
  checkUnique(issues, manifest.supportedLocales, ["shipped", "manifest", "supportedLocales"]);
  checkUnique(
    issues,
    manifest.packs.map(({ id }) => id),
    ["shipped", "manifest", "packs"],
    "id",
  );
  checkUnique(
    issues,
    manifest.assets.map(({ id }) => id),
    ["shipped", "manifest", "assets"],
    "id",
  );
  checkUnique(
    issues,
    bundle.shipped.levels.map(({ id }) => id),
    ["shipped", "levels"],
    "id",
  );
  checkOrder(issues, manifest.packs, ["shipped", "manifest", "packs"]);

  if (!manifest.supportedLocales.includes(manifest.defaultLocale))
    addIssue(
      issues,
      "missing_default_locale",
      ["shipped", "manifest", "defaultLocale"],
      "default locale must be included in supportedLocales",
    );

  const levels = new Map(bundle.shipped.levels.map((level, index) => [level.id, { level, index }]));
  const assets = new Set(manifest.assets.map(({ id }) => id));
  const packIds = new Set(manifest.packs.map(({ id }) => id));
  const listedLevels = new Set<string>();

  for (const locale of Object.keys(bundle.shipped.locales)) {
    if (!manifest.supportedLocales.includes(locale))
      addIssue(
        issues,
        "unknown_locale",
        ["shipped", "locales", locale],
        "locale catalog is not declared in supportedLocales",
      );
  }

  manifest.assets.forEach((asset, index) => {
    if (!isSafeAssetPath(asset.path))
      addIssue(
        issues,
        "unsafe_asset_path",
        ["shipped", "manifest", "assets", index, "path"],
        "asset path must be a normalized relative path below assets/",
      );
  });

  manifest.packs.forEach((pack, packIndex) => {
    checkUnique(issues, pack.levelIds, ["shipped", "manifest", "packs", packIndex, "levelIds"]);
    pack.levelIds.forEach((levelId, levelIndex) => {
      const entry = levels.get(levelId);
      if (!entry)
        addIssue(
          issues,
          "broken_level_ref",
          ["shipped", "manifest", "packs", packIndex, "levelIds", levelIndex],
          `unknown level '${levelId}'`,
        );
      else if (entry.level.packId !== pack.id)
        addIssue(
          issues,
          "pack_mismatch",
          ["shipped", "levels", entry.index, "packId"],
          `level is listed by pack '${pack.id}'`,
        );
      else if (entry.level.order !== levelIndex)
        addIssue(
          issues,
          "invalid_order",
          ["shipped", "levels", entry.index, "order"],
          `expected order ${levelIndex} within pack '${pack.id}', received ${entry.level.order}`,
        );
      listedLevels.add(levelId);
    });
    if (pack.artRef && !assets.has(pack.artRef))
      addIssue(
        issues,
        "broken_asset_ref",
        ["shipped", "manifest", "packs", packIndex, "artRef"],
        `unknown asset '${pack.artRef}'`,
      );
  });

  bundle.shipped.levels.forEach((level, levelIndex) => {
    if (!packIds.has(level.packId))
      addIssue(
        issues,
        "broken_pack_ref",
        ["shipped", "levels", levelIndex, "packId"],
        `unknown pack '${level.packId}'`,
      );
    if (!listedLevels.has(level.id))
      addIssue(
        issues,
        "unlisted_level",
        ["shipped", "levels", levelIndex, "id"],
        "level is not listed by a pack",
      );
    checkUnique(
      issues,
      level.categories.map(({ id }) => id),
      ["shipped", "levels", levelIndex, "categories"],
      "id",
    );
    checkUnique(
      issues,
      level.cards.map(({ id }) => id),
      ["shipped", "levels", levelIndex, "cards"],
      "id",
    );
    checkOrder(issues, level.categories, ["shipped", "levels", levelIndex, "categories"]);
    const categories = new Set(level.categories.map(({ id }) => id));
    const counts = new Map(level.categories.map(({ id }) => [id, 0]));
    level.cards.forEach((card, cardIndex) => {
      if (!categories.has(card.correctCategoryId))
        addIssue(
          issues,
          "broken_category_ref",
          ["shipped", "levels", levelIndex, "cards", cardIndex, "correctCategoryId"],
          `unknown category '${card.correctCategoryId}'`,
        );
      else counts.set(card.correctCategoryId, (counts.get(card.correctCategoryId) ?? 0) + 1);
      if (card.visual && !assets.has(card.visual.assetId))
        addIssue(
          issues,
          "broken_asset_ref",
          ["shipped", "levels", levelIndex, "cards", cardIndex, "visual", "assetId"],
          `unknown asset '${card.visual.assetId}'`,
        );
    });
    level.categories.forEach((category, categoryIndex) => {
      if ((counts.get(category.id) ?? 0) === 0)
        addIssue(
          issues,
          "empty_category",
          ["shipped", "levels", levelIndex, "categories", categoryIndex],
          "category must be the answer for at least one card",
        );
    });
  });

  const keys = requiredKeys(bundle);
  manifest.supportedLocales.forEach((locale) => {
    const catalog = bundle.shipped.locales[locale];
    if (!catalog) {
      addIssue(
        issues,
        "missing_locale",
        ["shipped", "locales", locale],
        `missing catalog for '${locale}'`,
      );
      return;
    }
    for (const key of keys) {
      if (!(key in catalog))
        addIssue(
          issues,
          "missing_localization_key",
          ["shipped", "locales", locale, key],
          "missing required key",
        );
    }
  });
}

function validateEditorial(bundle: ContentBundle, issues: ContentIssue[]): void {
  checkUnique(
    issues,
    bundle.editorial.levels.map(({ levelId }) => levelId),
    ["editorial", "levels"],
    "levelId",
  );
  checkUnique(
    issues,
    bundle.editorial.assetRights.map(({ assetId }) => assetId),
    ["editorial", "assetRights"],
    "assetId",
  );
  const editorialLevels = new Map(
    bundle.editorial.levels.map((entry, index) => [entry.levelId, { entry, index }]),
  );
  const levels = new Map(bundle.shipped.levels.map((level) => [level.id, level]));
  bundle.editorial.levels.forEach((editorial, editorialIndex) => {
    const level = levels.get(editorial.levelId);
    if (!level) {
      addIssue(
        issues,
        "broken_editorial_level_ref",
        ["editorial", "levels", editorialIndex, "levelId"],
        `unknown level '${editorial.levelId}'`,
      );
      return;
    }
    checkUnique(
      issues,
      editorial.claims.map(({ claimRef }) => claimRef),
      ["editorial", "levels", editorialIndex, "claims"],
      "claimRef",
    );
    const cardIds = new Set(level.cards.map(({ id }) => id));
    editorial.claims.forEach((claim, claimIndex) => {
      const cardId = claim.claimRef.split(".")[1];
      if (!cardId || !cardIds.has(cardId))
        addIssue(
          issues,
          "broken_editorial_card_ref",
          ["editorial", "levels", editorialIndex, "claims", claimIndex, "claimRef"],
          `claim references unknown card '${cardId ?? ""}'`,
        );
    });
  });
  bundle.shipped.levels.forEach((level) => {
    const editorial = editorialLevels.get(level.id);
    if (!editorial) {
      addIssue(
        issues,
        "missing_editorial",
        ["editorial", "levels"],
        `missing editorial record for '${level.id}'`,
      );
      return;
    }
    const claims = new Set(editorial.entry.claims.map(({ claimRef }) => claimRef));
    level.cards.forEach((card) => {
      const claimRef = `cards.${card.id}.answer`;
      if (!claims.has(claimRef))
        addIssue(
          issues,
          "missing_editorial_claim",
          ["editorial", "levels", editorial.index, "claims"],
          `missing '${claimRef}'`,
        );
    });
  });
  const rights = new Set(bundle.editorial.assetRights.map(({ assetId }) => assetId));
  const assetIds = new Set(bundle.shipped.manifest.assets.map(({ id }) => id));
  bundle.editorial.assetRights.forEach((rightsEntry, rightsIndex) => {
    if (!assetIds.has(rightsEntry.assetId))
      addIssue(
        issues,
        "broken_asset_rights_ref",
        ["editorial", "assetRights", rightsIndex, "assetId"],
        `unknown asset '${rightsEntry.assetId}'`,
      );
  });
  bundle.shipped.manifest.assets.forEach((asset) => {
    if (!rights.has(asset.id))
      addIssue(
        issues,
        "missing_asset_rights",
        ["editorial", "assetRights"],
        `missing rights record for '${asset.id}'`,
      );
  });
}

export function validateContent(document: unknown): ContentValidationResult {
  const parsed = contentBundleSchema.safeParse(document);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.flatMap((issue) =>
        issue.code === "unrecognized_keys"
          ? issue.keys.map((key) => ({
              code: `schema_${issue.code}`,
              path: location([...issue.path, key]),
              message: `Unrecognized key '${key}'`,
            }))
          : [
              {
                code: `schema_${issue.code}`,
                path: location(issue.path),
                message: issue.message,
              },
            ],
      ),
    };
  }
  const issues: ContentIssue[] = [];
  validateReferences(parsed.data, issues);
  validateEditorial(parsed.data, issues);
  issues.sort(
    (left, right) => left.path.localeCompare(right.path) || left.code.localeCompare(right.code),
  );
  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    bundle: parsed.data,
    canonicalShipped: canonicalize(parsed.data.shipped),
    checksum: contentChecksum(parsed.data.shipped),
  };
}
