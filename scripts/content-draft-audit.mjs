import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const draftDirectory = path.join(root, "packages/game-content/editorial/drafts");
const contentDirectory = path.join(root, "packages/game-content/content");
const id = z.string().regex(/^[a-z][a-z0-9_]*$/u);
const key = z.string().regex(/^[a-z][a-z0-9_.]*$/u);
const source = z
  .object({
    title: z.string().min(1),
    publisherOrAuthor: z.string().min(1),
    urlOrCitation: z.string().url(),
    accessedAt: z.iso.date(),
  })
  .strict();
const pendingReview = z
  .object({
    author: z.string().min(1),
    factChecker: z.null(),
    approver: z.null(),
    status: z.literal("pending"),
    approvedAt: z.null(),
  })
  .strict();
const card = z
  .object({
    id,
    titleKey: key,
    shortTitleKey: key.optional(),
    correctCategoryId: id,
    explanationKey: key,
  })
  .strict();
const level = z
  .object({
    id,
    packId: id,
    order: z.number().int().nonnegative(),
    titleKey: key,
    subtitleKey: key.optional(),
    difficulty: z.number().int().min(1).max(5),
    mode: z.literal("single_category"),
    categories: z
      .array(z.object({ id, titleKey: key, order: z.number().int().nonnegative() }).strict())
      .min(2)
      .max(5),
    cards: z.array(card).min(1).max(18),
    completionKey: key,
  })
  .strict();
const claim = z
  .object({
    claimRef: z.string().regex(/^cards\.[a-z][a-z0-9_]*\.answer$/u),
    sources: z.array(source).min(1),
    review: pendingReview,
    notes: z.string(),
  })
  .strict();
const draft = z
  .object({
    schemaVersion: z.literal(1),
    pack: z
      .object({
        id,
        theme: id,
        titleKey: key,
        descriptionKey: key,
        status: z.literal("draft"),
        approval: z.null(),
      })
      .strict(),
    levels: z.array(level).length(2),
    en: z.record(key, z.string().min(1)),
    editorial: z.array(z.object({ levelId: id, claims: z.array(claim) }).strict()).length(2),
  })
  .strict();

const collectJson = async (directory) => {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await collectJson(target)));
    else if (entry.isFile() && entry.name.endsWith(".json")) files.push(target);
  }
  return files;
};

const assertUnique = (values, label) => {
  if (new Set(values).size !== values.length) throw new Error(`${label} must be unique`);
};

export const auditDraftDocument = (input, shippedText = "") => {
  const document = draft.parse(input);
  const levelIds = document.levels.map((item) => item.id);
  assertUnique(levelIds, "draft level IDs");
  if (document.levels.some((item) => item.packId !== document.pack.id))
    throw new Error("every level must reference the draft pack");
  if (
    shippedText.includes(`"${document.pack.id}"`) ||
    levelIds.some((levelId) => shippedText.includes(`"${levelId}"`))
  ) {
    throw new Error("draft IDs must not occur in shipped content");
  }
  const editorialByLevel = new Map(document.editorial.map((item) => [item.levelId, item]));
  assertUnique(
    document.editorial.map((item) => item.levelId),
    "editorial level IDs",
  );
  const requiredKeys = new Set([document.pack.titleKey, document.pack.descriptionKey]);
  for (const item of document.levels) {
    assertUnique(
      item.categories.map((category) => category.id),
      `${item.id} category IDs`,
    );
    assertUnique(
      item.categories.map((category) => category.order),
      `${item.id} category order`,
    );
    assertUnique(
      item.cards.map((entry) => entry.id),
      `${item.id} card IDs`,
    );
    const categories = new Set(item.categories.map((category) => category.id));
    if (item.cards.some((entry) => !categories.has(entry.correctCategoryId)))
      throw new Error(`${item.id} has an unknown card category`);
    const editorialLevel = editorialByLevel.get(item.id);
    if (!editorialLevel) throw new Error(`${item.id} is missing editorial evidence`);
    const expectedClaims = item.cards.map((entry) => `cards.${entry.id}.answer`).sort();
    const actualClaims = editorialLevel.claims.map((entry) => entry.claimRef).sort();
    assertUnique(actualClaims, `${item.id} claim refs`);
    if (JSON.stringify(actualClaims) !== JSON.stringify(expectedClaims))
      throw new Error(`${item.id} claims must exactly cover its cards`);
    requiredKeys.add(item.titleKey);
    if (item.subtitleKey) requiredKeys.add(item.subtitleKey);
    requiredKeys.add(item.completionKey);
    for (const category of item.categories) requiredKeys.add(category.titleKey);
    for (const entry of item.cards) {
      requiredKeys.add(entry.titleKey);
      if (entry.shortTitleKey) requiredKeys.add(entry.shortTitleKey);
      requiredKeys.add(entry.explanationKey);
    }
  }
  const localeKeys = Object.keys(document.en).sort();
  const expectedKeys = [...requiredKeys].sort();
  if (JSON.stringify(localeKeys) !== JSON.stringify(expectedKeys))
    throw new Error("English draft catalog must exactly cover referenced keys");
  return {
    packId: document.pack.id,
    levelCount: document.levels.length,
    claimCount: document.editorial.reduce((n, item) => n + item.claims.length, 0),
    releaseReady: false,
  };
};

export const runDraftAudit = async () => {
  const shippedFiles = await collectJson(contentDirectory);
  const shippedText = (await Promise.all(shippedFiles.map((file) => readFile(file, "utf8")))).join(
    "\n",
  );
  const draftFiles = await collectJson(draftDirectory);
  const results = [];
  for (const file of draftFiles.sort())
    results.push(auditDraftDocument(JSON.parse(await readFile(file, "utf8")), shippedText));
  return results;
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const results = await runDraftAudit();
  console.log(
    `Draft content audit passed: ${results.length} pack(s), ${results.reduce((n, item) => n + item.levelCount, 0)} levels, approvals pending.`,
  );
}
