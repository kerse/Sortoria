import type { DecodeResult } from "./types.js";

export type RecoveryResult<T> = Readonly<{
  source: "primary" | "backup" | "fallback";
  result: DecodeResult<T>;
}>;

export function decodeWithBackup<T>(
  primary: unknown,
  backup: unknown,
  decode: (document: unknown) => DecodeResult<T>,
): RecoveryResult<T> {
  const primaryResult = decode(primary);
  if (primaryResult.ok || primaryResult.reason === "future_version")
    return { source: "primary", result: primaryResult };
  const backupResult = decode(backup);
  if (backupResult.ok || backupResult.reason === "future_version")
    return { source: "backup", result: backupResult };
  return { source: "fallback", result: primaryResult };
}
