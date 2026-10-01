import { describe, expect, it } from "vitest";

import { isDuplicateInteraction } from "./recent-interactions";

describe("isDuplicateInteraction", () => {
  it("returns false the first time an id is seen", () => {
    expect(isDuplicateInteraction(`id-${Math.random()}`)).toBe(false);
  });

  it("returns true when the same id is seen again", () => {
    const id = `dup-${Math.random()}`;
    expect(isDuplicateInteraction(id)).toBe(false);
    expect(isDuplicateInteraction(id)).toBe(true);
    expect(isDuplicateInteraction(id)).toBe(true);
  });

  it("treats different ids independently", () => {
    const a = `a-${Math.random()}`;
    const b = `b-${Math.random()}`;
    expect(isDuplicateInteraction(a)).toBe(false);
    expect(isDuplicateInteraction(b)).toBe(false);
  });
});
