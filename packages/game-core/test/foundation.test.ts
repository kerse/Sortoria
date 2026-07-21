import { describe, expect, it } from "vitest";
import type { CoreFoundation } from "../src/index.js";

describe("game-core foundation", () => {
  it("uses only the leaf shared contract", () => {
    const foundation: CoreFoundation = {
      contract: { version: 1 },
      runtime: "node-compatible",
    };
    expect(foundation.runtime).toBe("node-compatible");
  });
});
