import { describe, expect, it } from "vitest";

import { withRetries } from "./retry";

function failingTimes(n: number) {
  let calls = 0;
  const task = async () => {
    calls++;
    if (calls <= n) throw new Error(`fail ${calls}`);
    return "ok";
  };
  return { task, calls: () => calls };
}

describe("withRetries", () => {
  it("recovers from a transient failure, waiting the given delay", async () => {
    const slept: number[] = [];
    const { task, calls } = failingTimes(1);
    await expect(withRetries(task, [500, 2000], async (ms) => void slept.push(ms))).resolves.toBe("ok");
    expect(calls()).toBe(2);
    expect(slept).toEqual([500]);
  });

  it("gives up after one try per delay plus a final one, with the last error", async () => {
    const slept: number[] = [];
    const { task, calls } = failingTimes(Infinity);
    await expect(withRetries(task, [500, 2000], async (ms) => void slept.push(ms))).rejects.toThrow("fail 3");
    expect(calls()).toBe(3);
    expect(slept).toEqual([500, 2000]);
  });

  it("does not wait when the first try succeeds", async () => {
    const slept: number[] = [];
    await withRetries(async () => 1, [500], async (ms) => void slept.push(ms));
    expect(slept).toEqual([]);
  });
});
