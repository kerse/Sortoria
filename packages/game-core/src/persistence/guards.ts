export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

export function schemaVersion(value: unknown): number | undefined {
  if (!isRecord(value)) return undefined;
  const version = value.schemaVersion;
  return Number.isSafeInteger(version) && (version as number) >= 1
    ? (version as number)
    : undefined;
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}
