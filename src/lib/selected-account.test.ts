import { describe, expect, it, beforeEach } from "vitest";

// The node test environment has no window: a minimal localStorage is enough here.
const store = new Map<string, string>();
Object.assign(globalThis, { window: { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k), clear: () => store.clear() } } });
import { resolveSelectedAccount, setSelectedAccount } from "./selected-account";
import { HOME_ACCOUNT_STORAGE_KEY } from "./home-account-view";

const accounts = [{ id: "a", name: "A" }, { id: "b", name: "B", archivedAt: "2026-01-01T00:00:00Z" }];

describe("selected account", () => {
  beforeEach(() => window.localStorage.clear());
  it("keeps a visible account and falls back to all for anything else", () => {
    expect(resolveSelectedAccount("a", accounts)).toBe("a");
    expect(resolveSelectedAccount("b", accounts)).toBe("all");
    expect(resolveSelectedAccount("gone", accounts)).toBe("all");
    expect(resolveSelectedAccount(null, accounts)).toBe("all");
  });
  it("stores a choice under the home tab key and clears it for all accounts", () => {
    setSelectedAccount("a");
    expect(window.localStorage.getItem(HOME_ACCOUNT_STORAGE_KEY)).toBe("a");
    setSelectedAccount("all");
    expect(window.localStorage.getItem(HOME_ACCOUNT_STORAGE_KEY)).toBeNull();
  });
});
