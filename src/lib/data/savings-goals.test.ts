import { afterEach, describe, expect, it, vi } from "vitest";
import { goalChanges, moveSavingsGoalMoney, validateGoal } from "@/lib/data/savings-goals";

describe("validateGoal", () => {
  const ok = { name: "  เที่ยวญี่ปุ่น ", targetAmount: 45000, savedAmount: 0, targetDate: null };
  it("trims the name and accepts a valid goal", () => {
    expect(validateGoal(ok).name).toBe("เที่ยวญี่ปุ่น");
  });
  it.each([
    [{ ...ok, name: " " }, "goal name"],
    [{ ...ok, targetAmount: 0 }, "target must be above 0"],
    [{ ...ok, targetAmount: 10.005 }, "decimal"],
    [{ ...ok, savedAmount: -1 }, "cannot be negative"],
    [{ ...ok, targetDate: "1/4/2027" }, "date"],
  ])("rejects %o", (input, message) => {
    expect(() => validateGoal(input)).toThrow(message);
  });
});

describe("goalChanges", () => {
  const goal = { id: "g1", name: "Trip", targetAmount: 45000, savedAmount: 1000, targetDate: null, isArchived: false };
  const shown = { name: "Trip", targetAmount: 45000, savedAmount: 1000, targetDate: null };
  it("leaves the saved amount out when only the name changed", () => {
    expect(goalChanges(goal, { ...shown, name: "Japan" })).toEqual({ name: "Japan" });
  });
  it("sends the amount the form started from along with a corrected one", () => {
    expect(goalChanges(goal, { ...shown, savedAmount: 1200 })).toEqual({ savedAmount: 1200, expectedSavedAmount: 1000 });
  });
  it("can clear the target date", () => {
    expect(goalChanges({ ...goal, targetDate: "2027-04-01" }, shown)).toEqual({ targetDate: null });
  });
});

describe("moveSavingsGoalMoney", () => {
  const answer = (status: number, body: unknown) => vi.stubGlobal("fetch", async () => Response.json(body, { status }));
  const move = () => moveSavingsGoalMoney("11111111-1111-4111-8111-111111111111", 500);
  afterEach(() => vi.unstubAllGlobals());

  it("asks to check the amount when it is not known whether the money was saved", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    await expect(move()).rejects.toThrow("Check the saved amount");
    answer(504, {});
    await expect(move()).rejects.toThrow("Check the saved amount");
  });
  it("shows the reason when the server refused", async () => {
    answer(409, { error: { code: "CONFLICT", message: "You can take out up to ฿100.00" } });
    await expect(move()).rejects.toThrow("You can take out up to ฿100.00");
  });
});
