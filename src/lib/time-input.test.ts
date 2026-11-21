import { describe, expect, it } from "vitest";

import { formatTimeDigits, parseTimeInput } from "./time-input";

describe("formatTimeDigits", () => {
  it.each([
    ["", ""],
    ["1", "1"],
    ["14", "14"],
    ["143", "14:3"],
    ["1430", "14:30"],
    ["14305", "14:30:5"],
    ["143059", "14:30:59"],
    ["14:30:59", "14:30:59"],
    ["1a4b3c0", "14:30"],
    ["14305999", "14:30:59"],
  ])("lays out %j as %j", (typed, shown) => {
    expect(formatTimeDigits(typed)).toBe(shown);
  });
});

describe("parseTimeInput", () => {
  it("accepts a full time with or without seconds", () => {
    expect(parseTimeInput("14:30")).toBe("14:30");
    expect(parseTimeInput("00:00")).toBe("00:00");
    expect(parseTimeInput("23:59:59")).toBe("23:59:59");
  });

  it.each(["", "1", "14", "14:3", "14:30:5", "24:00", "12:60", "12:30:60", "9:05", "ab:cd", "14:30 PM"])(
    "rejects %j",
    (text) => {
      expect(parseTimeInput(text)).toBeNull();
    },
  );
});
