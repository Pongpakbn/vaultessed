import { describe, expect, it, vi } from "vitest";

import { onApiSave, withSaveNotice } from "./api-client";

const answer = (status: number) => withSaveNotice(async () => new Response("{}", { status }));

describe("withSaveNotice", () => {
  it("tells listeners about successful saves only", async () => {
    const listener = vi.fn();
    const stop = onApiSave(listener);
    await answer(200)("/api/v1/expenses");
    await answer(400)("/api/v1/expenses", { method: "POST" });
    expect(listener).not.toHaveBeenCalled();
    await answer(201)("/api/v1/expenses", { method: "POST" });
    await answer(200)("/api/v1/bills/1", { method: "DELETE" });
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    await answer(201)("/api/v1/expenses", { method: "POST" });
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it("ignores the profile call every page load makes", async () => {
    const listener = vi.fn();
    const stop = onApiSave(listener);
    await answer(200)("/api/v1/profile", { method: "POST" });
    expect(listener).not.toHaveBeenCalled();
    stop();
  });
});
