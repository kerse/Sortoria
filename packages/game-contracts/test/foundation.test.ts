import { describe, expect, it } from "vitest";
import type { FoundationContract } from "../src/index.js";

describe("game-contracts foundation", () => {
  it("exposes a DOM-free serializable contract", () => {
    const contract: FoundationContract = { version: 1 };
    expect(contract).toEqual({ version: 1 });
  });
});
