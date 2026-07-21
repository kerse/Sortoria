import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const editorialDirectory = path.join(root, "packages/game-content/editorial");
const draftDirectory = path.join(editorialDirectory, "drafts");
const localizationPlanPath = path.join(editorialDirectory, "localization-plan.json");
const launchPlanPath = path.join(editorialDirectory, "launch-plan.json");

export const REQUIRED_LOCALES = ["en", "es", "pt-BR", "de", "fr", "ja", "ko", "ru", "tr", "id"];
export const TARGET_LOCALES = REQUIRED_LOCALES.filter((locale) => locale !== "en");

const sha256 = z.string().regex(/^[a-f0-9]{64}$/u);
const catalog = z.record(z.string().min(1), z.string());
const target = z
  .object({
    locale: z.string().min(1),
    status: z.enum(["pending", "draft"]),
    sourceContentSha256: sha256.nullable(),
    catalogPath: z
      .string()
      .regex(/^locales\/[A-Za-z-]+\.json$/u)
      .nullable(),
    catalogContentSha256: sha256.nullable(),
    translator: z.null(),
    reviewer: z.null(),
    approver: z.null(),
    approvedAt: z.null(),
  })
  .strict();
const localeDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    locale: z.string().min(1),
    sourceContentSha256: sha256,
    catalog,
  })
  .strict();
const workspaceSchema = z
  .object({
    schemaVersion: z.literal(1),
    status: z.literal("draft"),
    launchLocales: z.array(z.string().min(1)),
    source: z
      .object({
        locale: z.literal("en"),
        packIds: z.array(z.string().min(1)),
        keyCount: z.number().int().positive(),
        contentSha256: sha256,
      })
      .strict(),
    targets: z.array(target),
    pseudolocale: z
      .object({
        locale: z.literal("en-XA"),
        generatedFrom: z.literal("en"),
        contentSha256: sha256,
      })
      .strict(),
    approval: z.null(),
  })
  .strict();

const assertExactArray = (actual, expected, label) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`${label} must exactly match ${expected.join(", ")}`);
};

const sortedEntries = (value) =>
  Object.entries(value).sort(([left], [right]) => left.localeCompare(right, "en"));

export const computeCatalogSha256 = (value) =>
  createHash("sha256")
    .update(JSON.stringify(sortedEntries(value)))
    .digest("hex");

const tokenPattern = /(\{[^{}]+\}|<\/?[A-Za-z][^<>]*>)/gu;

export const extractMessageTokens = (value) => value.match(tokenPattern) ?? [];

const accents = {
  A: "Å",
  B: "Ɓ",
  C: "Ç",
  D: "Ð",
  E: "É",
  F: "Ƒ",
  G: "Ĝ",
  H: "Ĥ",
  I: "Î",
  J: "Ĵ",
  K: "Ķ",
  L: "Ļ",
  M: "Ṁ",
  N: "Ñ",
  O: "Ö",
  P: "Þ",
  Q: "Q",
  R: "Ŕ",
  S: "Š",
  T: "Ţ",
  U: "Û",
  V: "Ṽ",
  W: "Ŵ",
  X: "Ẋ",
  Y: "Ý",
  Z: "Ž",
  a: "å",
  b: "ƀ",
  c: "ç",
  d: "ð",
  e: "é",
  f: "ƒ",
  g: "ĝ",
  h: "ĥ",
  i: "î",
  j: "ĵ",
  k: "ķ",
  l: "ļ",
  m: "ṁ",
  n: "ñ",
  o: "ö",
  p: "þ",
  q: "q",
  r: "ŕ",
  s: "š",
  t: "ţ",
  u: "û",
  v: "ṽ",
  w: "ŵ",
  x: "ẋ",
  y: "ý",
  z: "ž",
};

const pseudolocalizeText = (value) =>
  value.replace(/[A-Za-z]/gu, (letter) => {
    const accented = accents[letter] ?? letter;
    return /[AEIOUaeiou]/u.test(letter) ? `${accented}${accented}` : accented;
  });

export const pseudolocalize = (value) => {
  const parts = value.split(tokenPattern);
  return `⟦${parts
    .map((part) =>
      extractMessageTokens(part).length === 1 && part.match(tokenPattern)?.[0] === part
        ? part
        : pseudolocalizeText(part),
    )
    .join("")}⟧`;
};

export const generatePseudoCatalog = (sourceCatalog) =>
  Object.fromEntries(
    sortedEntries(sourceCatalog).map(([key, value]) => [key, pseudolocalize(value)]),
  );

export const deriveSourceCatalog = (draftDocuments, expectedPackIds) => {
  const byPack = new Map();
  for (const document of draftDocuments) {
    if (!document?.pack?.id || !document?.en || typeof document.en !== "object")
      throw new Error("every localization source draft must have pack.id and an English catalog");
    if (byPack.has(document.pack.id))
      throw new Error(`duplicate localization source pack ${document.pack.id}`);
    byPack.set(document.pack.id, document);
  }
  assertExactArray([...byPack.keys()].sort(), [...expectedPackIds].sort(), "source draft pack set");
  const sourceCatalog = {};
  for (const packId of expectedPackIds) {
    const document = byPack.get(packId);
    for (const [key, value] of sortedEntries(document.en)) {
      if (Object.hasOwn(sourceCatalog, key))
        throw new Error(`duplicate English source key across packs: ${key}`);
      if (typeof value !== "string" || value.trim().length === 0)
        throw new Error(`English source value must not be empty or whitespace: ${key}`);
      sourceCatalog[key] = value;
    }
  }
  return Object.fromEntries(sortedEntries(sourceCatalog));
};

const validateTargetCatalog = (targetLocale, targetCatalog, sourceCatalog) => {
  const sourceKeys = Object.keys(sourceCatalog).sort();
  const targetKeys = Object.keys(targetCatalog).sort();
  if (JSON.stringify(targetKeys) !== JSON.stringify(sourceKeys)) {
    const missing = sourceKeys.filter((key) => !Object.hasOwn(targetCatalog, key));
    const unknown = targetKeys.filter((key) => !Object.hasOwn(sourceCatalog, key));
    throw new Error(
      `${targetLocale} catalog key set mismatch; missing=${missing.join(",")}; unknown=${unknown.join(",")}`,
    );
  }
  for (const key of sourceKeys) {
    const value = targetCatalog[key];
    if (value.trim().length === 0)
      throw new Error(`${targetLocale} catalog value must not be empty or whitespace: ${key}`);
    const sourceTokens = extractMessageTokens(sourceCatalog[key]);
    const targetTokens = extractMessageTokens(value);
    if (JSON.stringify(targetTokens) !== JSON.stringify(sourceTokens))
      throw new Error(`${targetLocale} placeholder/tag mismatch: ${key}`);
  }
};

export const auditLocalizationWorkspace = (
  input,
  launchPlan,
  draftDocuments,
  localeDocuments = {},
) => {
  const workspace = workspaceSchema.parse(input);
  assertExactArray(launchPlan.locales, REQUIRED_LOCALES, "launch locale set");
  assertExactArray(workspace.launchLocales, REQUIRED_LOCALES, "localization workspace locale set");
  const launchPackIds = launchPlan.packs.map((pack) => pack.id);
  assertExactArray(workspace.source.packIds, launchPackIds, "localization source pack set");
  const sourceCatalog = deriveSourceCatalog(draftDocuments, launchPackIds);
  const sourceContentSha256 = computeCatalogSha256(sourceCatalog);
  if (workspace.source.keyCount !== Object.keys(sourceCatalog).length)
    throw new Error("localization source key count drift");
  if (workspace.source.contentSha256 !== sourceContentSha256)
    throw new Error("localization source content checksum drift");
  const targetLocales = workspace.targets.map((item) => item.locale);
  assertExactArray(targetLocales, TARGET_LOCALES, "localization target locale set");
  if (new Set(targetLocales).size !== targetLocales.length)
    throw new Error("localization target locales must be unique");
  let catalogCount = 0;
  let pendingTargetCount = 0;
  for (const item of workspace.targets) {
    if (item.status === "pending") {
      pendingTargetCount += 1;
      if (
        item.sourceContentSha256 !== null ||
        item.catalogPath !== null ||
        item.catalogContentSha256 !== null
      )
        throw new Error(`${item.locale} pending target cannot bind a catalog`);
      continue;
    }
    catalogCount += 1;
    if (!item.catalogPath || !item.catalogContentSha256 || !item.sourceContentSha256)
      throw new Error(`${item.locale} draft target must bind a catalog and checksums`);
    if (item.catalogPath !== `locales/${item.locale}.json`)
      throw new Error(`${item.locale} catalog path must match its locale`);
    const localeDocument = localeDocumentSchema.parse(localeDocuments[item.catalogPath]);
    if (localeDocument.locale !== item.locale)
      throw new Error(`${item.locale} catalog document locale mismatch`);
    if (item.sourceContentSha256 !== sourceContentSha256)
      throw new Error(`${item.locale} catalog source checksum drift`);
    if (localeDocument.sourceContentSha256 !== sourceContentSha256)
      throw new Error(`${item.locale} catalog document source checksum drift`);
    if (computeCatalogSha256(localeDocument.catalog) !== item.catalogContentSha256)
      throw new Error(`${item.locale} catalog content checksum drift`);
    validateTargetCatalog(item.locale, localeDocument.catalog, sourceCatalog);
  }
  const generatedPseudoCatalog = generatePseudoCatalog(sourceCatalog);
  if (workspace.pseudolocale.contentSha256 !== computeCatalogSha256(generatedPseudoCatalog))
    throw new Error("pseudolocale checksum drift");
  return {
    sourceKeyCount: Object.keys(sourceCatalog).length,
    sourceContentSha256,
    targetLocaleCount: workspace.targets.length,
    pendingTargetCount,
    catalogCount,
    releaseReady: false,
  };
};

export const runLocalizationDraftAudit = async () => {
  const [workspace, launchPlan] = await Promise.all(
    [localizationPlanPath, launchPlanPath].map(async (file) =>
      JSON.parse(await readFile(file, "utf8")),
    ),
  );
  const draftDocuments = await Promise.all(
    launchPlan.packs.map(async (pack) =>
      JSON.parse(await readFile(path.join(draftDirectory, `${pack.id}.json`), "utf8")),
    ),
  );
  const localeDocuments = Object.fromEntries(
    await Promise.all(
      workspace.targets
        .filter((target) => target.catalogPath !== null)
        .map(async (target) => [
          target.catalogPath,
          JSON.parse(await readFile(path.join(editorialDirectory, target.catalogPath), "utf8")),
        ]),
    ),
  );
  return auditLocalizationWorkspace(workspace, launchPlan, draftDocuments, localeDocuments);
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runLocalizationDraftAudit();
  console.log(
    `Localization draft audit passed: ${result.sourceKeyCount} English source keys, ${result.pendingTargetCount} pending target locales, ${result.catalogCount} draft catalogs.`,
  );
}
