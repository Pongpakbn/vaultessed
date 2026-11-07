"use client";
import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { createEntryDraftStore, type EntryDraftStore } from "@/lib/entry-drafts";

const DraftContext = createContext<{ demo: EntryDraftStore; real: EntryDraftStore } | null>(null);

/** Keying this boundary prevents another account from inheriting a draft. */
export function AccountEntryDrafts({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return <EntryDraftsProvider key={user?.id ?? "signed-out"}>{children}</EntryDraftsProvider>;
}

export function EntryDraftsProvider({ children }: { children: ReactNode }) {
  const [stores] = useState(() => ({ demo: createEntryDraftStore(), real: createEntryDraftStore() }));
  return <DraftContext.Provider value={stores}>{children}</DraftContext.Provider>;
}

function useDraftStore(demo: boolean) {
  const stores = useContext(DraftContext);
  if (!stores) throw new Error("Quick entry requires EntryDraftsProvider");
  return demo ? stores.demo : stores.real;
}

export function useEntryDrafts(demo: boolean) {
  const store = useDraftStore(demo);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  return { store, ...snapshot };
}

/** Only successful writes rerender data readers; typing stays local to the form. */
export function useEntryWrites(demo: boolean) {
  const store = useDraftStore(demo);
  const revision = useSyncExternalStore(store.subscribe, () => store.getSnapshot().revision, () => store.getServerSnapshot().revision);
  return { store, revision, lastSaved: store.getSnapshot().lastSaved };
}
