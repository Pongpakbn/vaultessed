"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent } from "react";

/**
 * Opens a page's own "add" form when the URL says so (`?add=1`, which the mobile + button links to), then removes the
 * param so closing the form, reloading or going Back does not open it again. Pages that read it on the server
 * (/expenses, /incomes) use `initialAddOpen` instead; this is for the client-only pages.
 */
export function useAddIntent(onAdd: () => void) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const add = params.get("add") === "1";
  const open = useEffectEvent(onAdd);
  useEffect(() => {
    if (!add) return;
    open();
    const query = new URLSearchParams(window.location.search);
    query.delete("add");
    router.replace(`${pathname}${query.size ? `?${query}` : ""}`, { scroll: false });
  }, [add, pathname, router]);
}
