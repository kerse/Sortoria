import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalize, contentChecksum, validateContent } from "../src/index.js";

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
type InvalidCase = Readonly<{
  name: string;
  operation: "append-copy" | "set" | "delete";
  segments: readonly (number | string)[];
  sourceSegments?: readonly (number | string)[];
  value?: JsonValue;
  path: string;
}>;

const fixtureUrl = new URL("./fixtures/valid/bundle.json", import.meta.url);
const casesUrl = new URL("./fixtures/invalid/cases.json", import.meta.url);
const validFixture = JSON.parse(readFileSync(fixtureUrl, "utf8")) as JsonValue;
const invalidCases = JSON.parse(readFileSync(casesUrl, "utf8")) as InvalidCase[];

function childAt(value: JsonValue, segment: number | string): JsonValue {
  if (Array.isArray(value) && typeof segment === "number") {
    const child = value[segment];
    if (child === undefined) throw new Error(`Missing array segment ${segment}`);
    return child;
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const child = value[String(segment)];
    if (child === undefined) throw new Error(`Missing object segment ${String(segment)}`);
    return child;
  }
  throw new Error(`Cannot traverse segment ${String(segment)}`);
}

function mutate(fixture: JsonValue, invalidCase: InvalidCase): JsonValue {
  const document = structuredClone(fixture);
  if (invalidCase.operation === "append-copy") {
    if (!invalidCase.sourceSegments) throw new Error("append-copy requires sourceSegments");
    const target = invalidCase.segments.reduce(childAt, document);
    const source = invalidCase.sourceSegments.reduce(childAt, document);
    if (!Array.isArray(target)) throw new Error("append-copy target must be an array");
    target.push(structuredClone(source));
    return document;
  }
  const leaf = invalidCase.segments.at(-1);
  if (leaf === undefined) throw new Error("Mutation path must not be empty");
  const parent = invalidCase.segments.slice(0, -1).reduce(childAt, document);

  if (Array.isArray(parent) && typeof leaf === "number") {
    if (invalidCase.operation === "delete") parent.splice(leaf, 1);
    else parent[leaf] = invalidCase.value ?? null;
  } else if (parent !== null && typeof parent === "object" && !Array.isArray(parent)) {
    if (invalidCase.operation === "delete") delete parent[String(leaf)];
    else parent[String(leaf)] = invalidCase.value ?? null;
  } else throw new Error(`Invalid mutation parent for ${invalidCase.name}`);
  return document;
}

describe("content validator", () => {
  it("accepts the golden bundle and excludes editorial metadata from shipped output", () => {
    const result = validateContent(validFixture);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.checksum).toBe(
      "be17aa46b2fc3b8ad9cb87386472912c3e1923387cb39c396ee321a4b7813ec8",
    );
    expect({
      schemaVersion: result.bundle.shipped.manifest.schemaVersion,
      contentVersion: result.bundle.shipped.manifest.contentVersion,
      packIds: result.bundle.shipped.manifest.packs.map(({ id }) => id),
      levelIds: result.bundle.shipped.levels.map(({ id }) => id),
    }).toEqual({
      schemaVersion: 1,
      contentVersion: "1.0.0",
      packIds: ["foundation_pack"],
      levelIds: ["foundation_level"],
    });
    expect(result.canonicalShipped).not.toContain("Fixture Author");
    expect(result.canonicalShipped).not.toContain("private/rights");
    expect(result.canonicalShipped).toBe(canonicalize(result.bundle.shipped));
  });

  it("produces a deterministic canonical checksum", () => {
    expect(canonicalize({ second: 2, first: 1 })).toBe('{"first":1,"second":2}');
    expect(contentChecksum({ second: 2, first: 1 })).toBe(contentChecksum({ first: 1, second: 2 }));
    const first = validateContent(validFixture);
    const second = validateContent(structuredClone(validFixture));
    expect(first.ok && second.ok ? first.checksum : "invalid").toBe(
      first.ok && second.ok ? second.checksum : "unexpected",
    );
  });

  it.each(invalidCases)("rejects $name at its exact location", (invalidCase) => {
    const result = validateContent(mutate(validFixture, invalidCase));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map(({ path }) => path)).toContain(invalidCase.path);
  });
});
