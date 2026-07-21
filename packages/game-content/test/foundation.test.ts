import { describe, expect, it } from "vitest";
import type { ContentFoundation } from "../src/index.js";

describe("game-content foundation", () => {
  it("uses only the leaf shared contract", () => {
    const foundation: ContentFoundation = {
      contract: { version: 1 },
      validation: "zod-v1",
    };
    expect(foundation.validation).toBe("zod-v1");
  });
});
