import { toBangkokISODate } from "@/lib/finance-calc";

export type EntryKind = "expense" | "income";
export type SavedEntry = { kind: EntryKind; amount: number };
export type EntryFields = {
  amount: string;
  description: string;
  category: string;
  date: string;
  time: string;
  payment: string;
  note: string;
  /** "" = not chosen yet (the default account applies), "none" = no account, otherwise an account id. */
  account: string;
};
type Draft = { fields: EntryFields; status: "idle" | "saving" | "saved" | "error"; error: string; success: string };
type Snapshot = { kind: EntryKind; drafts: Record<EntryKind, Draft>; revision: number; lastSaved: SavedEntry | null };

/** A provider owns this store for one signed-in account. No browser storage
 * or server singleton: navigation retains drafts, reload/logout clears them. */
export function createEntryDraftStore(today = () => toBangkokISODate(new Date())) {
  const empty = (): Draft => ({ fields: { amount: "", description: "", category: "", date: today(), time: "", payment: "", note: "", account: "" }, status: "idle", error: "", success: "" });
  let snapshot: Snapshot = { kind: "expense", drafts: { expense: empty(), income: empty() }, revision: 0, lastSaved: null };
  const initialSnapshot = snapshot;
  const listeners = new Set<() => void>();
  const busy = () => Object.values(snapshot.drafts).some(draft => draft.status === "saving");
  const emit = () => listeners.forEach(listener => listener());
  function replace(kind: EntryKind, draft: Draft) {
    snapshot = { ...snapshot, drafts: { ...snapshot.drafts, [kind]: draft } };
    emit();
  }
  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initialSnapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    select(kind: EntryKind) {
      if (busy() || snapshot.kind === kind) return;
      snapshot = { ...snapshot, kind }; emit();
    },
    update(kind: EntryKind, patch: Partial<EntryFields>) {
      if (busy()) return;
      replace(kind, { fields: { ...snapshot.drafts[kind].fields, ...patch }, status: "idle", error: "", success: "" });
    },
    discard(kind: EntryKind) { if (!busy()) replace(kind, empty()); },
    async save(kind: EntryKind, write: (fields: Readonly<EntryFields>) => Promise<unknown>, success: string): Promise<boolean> {
      if (busy()) return false;
      const fields = { ...snapshot.drafts[kind].fields };
      replace(kind, { fields, status: "saving", error: "", success: "" });
      try {
        await write(fields);
      } catch (cause) {
        replace(kind, { fields, status: "error", error: cause instanceof Error ? cause.message : "Could not save. What you entered is still here. Please try again", success: "" });
        return false;
      }
      snapshot = { ...snapshot, revision: snapshot.revision + 1, lastSaved: { kind, amount: Number(fields.amount) } };
      replace(kind, { ...empty(), status: "saved", success });
      return true;
    },
  };
}

export type EntryDraftStore = ReturnType<typeof createEntryDraftStore>;

export function hasEntryDraft(fields: EntryFields) {
  return fields.date !== toBangkokISODate(new Date()) || Object.entries(fields).some(([key, value]) => key !== "date" && key !== "account" && value !== "");
}
