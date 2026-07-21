import { describe, expect, it } from "vitest";
import culture from "../packages/game-content/editorial/drafts/culture_starter.json" with {
  type: "json",
};
import geography from "../packages/game-content/editorial/drafts/geography_starter.json" with {
  type: "json",
};
import history from "../packages/game-content/editorial/drafts/history_starter.json" with {
  type: "json",
};
import nature from "../packages/game-content/editorial/drafts/nature_starter.json" with {
  type: "json",
};
import satisfying from "../packages/game-content/editorial/drafts/satisfying_starter.json" with {
  type: "json",
};
import science from "../packages/game-content/editorial/drafts/science_starter.json" with {
  type: "json",
};
import launchPlan from "../packages/game-content/editorial/launch-plan.json" with { type: "json" };
import german from "../packages/game-content/editorial/locales/de.json" with { type: "json" };
import indonesian from "../packages/game-content/editorial/locales/id.json" with { type: "json" };
import french from "../packages/game-content/editorial/locales/fr.json" with { type: "json" };
import japanese from "../packages/game-content/editorial/locales/ja.json" with { type: "json" };
import korean from "../packages/game-content/editorial/locales/ko.json" with { type: "json" };
import russian from "../packages/game-content/editorial/locales/ru.json" with { type: "json" };
import spanish from "../packages/game-content/editorial/locales/es.json" with { type: "json" };
import turkish from "../packages/game-content/editorial/locales/tr.json" with { type: "json" };
import portugueseBrazil from "../packages/game-content/editorial/locales/pt-BR.json" with {
  type: "json",
};
import workspace from "../packages/game-content/editorial/localization-plan.json" with {
  type: "json",
};
import {
  auditLocalizationWorkspace,
  computeCatalogSha256,
  deriveSourceCatalog,
  extractMessageTokens,
  generatePseudoCatalog,
  pseudolocalize,
} from "./content-localization-draft-audit.mjs";

const drafts = [history, science, geography, nature, culture, satisfying];
const packIds = launchPlan.packs.map((pack) => pack.id);
const existingLocaleDocuments = {
  "locales/de.json": german,
  "locales/es.json": spanish,
  "locales/fr.json": french,
  "locales/id.json": indonesian,
  "locales/ja.json": japanese,
  "locales/ko.json": korean,
  "locales/ru.json": russian,
  "locales/tr.json": turkish,
  "locales/pt-BR.json": portugueseBrazil,
};

const bindWorkspaceToDrafts = (inputWorkspace, inputDrafts) => {
  const sourceCatalog = deriveSourceCatalog(inputDrafts, packIds);
  inputWorkspace.source.keyCount = Object.keys(sourceCatalog).length;
  inputWorkspace.source.contentSha256 = computeCatalogSha256(sourceCatalog);
  inputWorkspace.pseudolocale.contentSha256 = computeCatalogSha256(
    generatePseudoCatalog(sourceCatalog),
  );
  return sourceCatalog;
};

const addCatalog = (inputWorkspace, sourceCatalog, locale = "es") => {
  const target = inputWorkspace.targets.find((item) => item.locale === locale);
  target.status = "draft";
  target.sourceContentSha256 = computeCatalogSha256(sourceCatalog);
  target.catalogPath = `locales/${locale}.json`;
  target.catalogContentSha256 = computeCatalogSha256(sourceCatalog);
  const localeDocuments = {
    ...structuredClone(existingLocaleDocuments),
    [target.catalogPath]: {
      schemaVersion: 1,
      locale,
      sourceContentSha256: target.sourceContentSha256,
      catalog: structuredClone(sourceCatalog),
    },
  };
  return { target, localeDocuments };
};

describe("content localization draft audit", () => {
  it("accepts all nine checksum-bound locale drafts", () => {
    expect(
      auditLocalizationWorkspace(workspace, launchPlan, drafts, existingLocaleDocuments),
    ).toMatchObject({
      sourceKeyCount: 280,
      targetLocaleCount: 9,
      pendingTargetCount: 0,
      catalogCount: 9,
      releaseReady: false,
    });
  });

  it("generates a deterministic pseudolocale while preserving placeholders and tags", () => {
    const source = "Save <strong>{count}</strong> items";
    expect(pseudolocalize(source)).toBe(pseudolocalize(source));
    expect(pseudolocalize(source)).not.toBe(source);
    expect(extractMessageTokens(pseudolocalize(source))).toEqual(extractMessageTokens(source));
  });

  it("rejects duplicate English keys across packs", () => {
    const copies = structuredClone(drafts);
    const duplicateKey = Object.keys(copies[0].en)[0];
    copies[1].en[duplicateKey] = "Duplicate";
    expect(() =>
      auditLocalizationWorkspace(workspace, launchPlan, copies, existingLocaleDocuments),
    ).toThrow(/duplicate English source key/u);
  });

  it("rejects source content drift", () => {
    const copy = structuredClone(workspace);
    copy.source.contentSha256 = "0".repeat(64);
    expect(() =>
      auditLocalizationWorkspace(copy, launchPlan, drafts, existingLocaleDocuments),
    ).toThrow(/checksum drift/u);
  });

  it("rejects launch locale set drift", () => {
    const launchCopy = structuredClone(launchPlan);
    launchCopy.locales.reverse();
    expect(() =>
      auditLocalizationWorkspace(workspace, launchCopy, drafts, existingLocaleDocuments),
    ).toThrow(/launch locale set/u);
  });

  it("rejects a missing target catalog key", () => {
    const copy = structuredClone(workspace);
    const sourceCatalog = deriveSourceCatalog(drafts, packIds);
    const { target, localeDocuments } = addCatalog(copy, sourceCatalog);
    delete localeDocuments[target.catalogPath].catalog[Object.keys(sourceCatalog)[0]];
    expect(() => auditLocalizationWorkspace(copy, launchPlan, drafts, localeDocuments)).toThrow(
      /checksum drift/u,
    );
    target.catalogContentSha256 = computeCatalogSha256(localeDocuments[target.catalogPath].catalog);
    expect(() => auditLocalizationWorkspace(copy, launchPlan, drafts, localeDocuments)).toThrow(
      /missing=/u,
    );
  });

  it("rejects an unknown target catalog key", () => {
    const copy = structuredClone(workspace);
    const sourceCatalog = deriveSourceCatalog(drafts, packIds);
    const { target, localeDocuments } = addCatalog(copy, sourceCatalog);
    localeDocuments[target.catalogPath].catalog["unknown.key"] = "Unknown";
    target.catalogContentSha256 = computeCatalogSha256(localeDocuments[target.catalogPath].catalog);
    expect(() => auditLocalizationWorkspace(copy, launchPlan, drafts, localeDocuments)).toThrow(
      /unknown=/u,
    );
  });

  it("rejects an empty or whitespace-only target value", () => {
    const copy = structuredClone(workspace);
    const sourceCatalog = deriveSourceCatalog(drafts, packIds);
    const { target, localeDocuments } = addCatalog(copy, sourceCatalog);
    localeDocuments[target.catalogPath].catalog[Object.keys(sourceCatalog)[0]] = "   ";
    target.catalogContentSha256 = computeCatalogSha256(localeDocuments[target.catalogPath].catalog);
    expect(() => auditLocalizationWorkspace(copy, launchPlan, drafts, localeDocuments)).toThrow(
      /whitespace/u,
    );
  });

  it("rejects placeholder or tag mismatch", () => {
    const copies = structuredClone(drafts);
    const sourceKey = Object.keys(copies[0].en)[0];
    copies[0].en[sourceKey] = "Save <strong>{count}</strong> items";
    const copy = structuredClone(workspace);
    const sourceCatalog = bindWorkspaceToDrafts(copy, copies);
    const { target, localeDocuments } = addCatalog(copy, sourceCatalog);
    localeDocuments[target.catalogPath].catalog[sourceKey] = "Save <strong>items</strong>";
    target.catalogContentSha256 = computeCatalogSha256(localeDocuments[target.catalogPath].catalog);
    expect(() => auditLocalizationWorkspace(copy, launchPlan, copies, localeDocuments)).toThrow(
      /placeholder\/tag mismatch/u,
    );
  });

  it("rejects a stale target catalog checksum", () => {
    const copy = structuredClone(workspace);
    const sourceCatalog = deriveSourceCatalog(drafts, packIds);
    const { localeDocuments } = addCatalog(copy, sourceCatalog);
    copy.targets[0].catalogContentSha256 = "0".repeat(64);
    expect(() => auditLocalizationWorkspace(copy, launchPlan, drafts, localeDocuments)).toThrow(
      /catalog content checksum drift/u,
    );
  });

  it("rejects claimed human work in the draft workspace", () => {
    const copy = structuredClone(workspace);
    copy.targets[0].translator = "Unverified translator";
    expect(() =>
      auditLocalizationWorkspace(copy, launchPlan, drafts, existingLocaleDocuments),
    ).toThrow();
  });
});
