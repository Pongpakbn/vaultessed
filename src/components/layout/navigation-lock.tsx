"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, forwardRef, useCallback, useContext, useEffect, useMemo, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

/**
 * "none": navigate freely. "confirm": there is unsaved work, so leaving asks first. "hard": something is being read or
 * written right now, so leaving is blocked until it finishes.
 */
export type NavigationLockMode = "none" | "confirm" | "hard";

type LockContext = {
  mode: NavigationLockMode;
  setMode: (mode: NavigationLockMode) => void;
  /** Run `proceed` now, after the user confirms, or never, depending on the lock. */
  guard: (proceed: () => void) => void;
};

const NavigationLockContext = createContext<LockContext>({ mode: "none", setMode: () => undefined, guard: proceed => proceed() });

/** Mounted once in the app shell; every navigation control in the shell goes through it. */
export function NavigationLockProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<NavigationLockMode>("none");
  const [pending, setPending] = useState<(() => void) | null>(null);
  const guard = useCallback((proceed: () => void) => {
    if (mode === "hard") return;
    if (mode === "confirm") { setPending(() => proceed); return; }
    proceed();
  }, [mode]);

  // A closed tab or a reload loses the same work a link would, so the browser asks too.
  useEffect(() => {
    if (mode === "none") return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [mode]);

  const value = useMemo(() => ({ mode, setMode, guard }), [mode, guard]);
  return (
    <NavigationLockContext.Provider value={value}>
      {children}
      {/* Once the lock is released (the work finished) there is nothing left to confirm. */}
      <AlertDialog open={pending !== null && mode === "confirm"} onOpenChange={open => { if (!open) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave this page?</AlertDialogTitle>
            <AlertDialogDescription>The statement entries you loaded are not saved yet. If you leave now you will need to choose the file and enter its password again</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { const go = pending; setPending(null); setMode("none"); go?.(); }}>Leave page</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </NavigationLockContext.Provider>
  );
}

export const useNavigationLock = () => useContext(NavigationLockContext);

/** Holds the lock `mode` for as long as the calling component is mounted (released on unmount). */
export function useLockNavigation(mode: NavigationLockMode) {
  const { setMode } = useNavigationLock();
  useEffect(() => {
    setMode(mode);
    return () => setMode("none");
  }, [mode, setMode]);
}

/**
 * next/link that respects the lock: blocked outright while "hard", behind the leave dialog while "confirm".
 * Pass it as `linkAs` to the design system's navigation components.
 *
 * `prefetch` is on by default: every page here is dynamic, so a normal link only prefetches loading.tsx and each click
 * shows that skeleton while the server answers, even when the page's data is already cached. The prefetched part is
 * small and holds no finance data (the pages load that themselves).
 */
export const LockedLink = forwardRef<HTMLAnchorElement, ComponentProps<typeof Link>>(function LockedLink({ onClick, href, prefetch = true, ...props }, ref) {
  const { mode, guard } = useNavigationLock();
  const router = useRouter();
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || mode === "none") return;
    // Opening in a new tab or window keeps this page's work.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    guard(() => router.push(typeof href === "string" ? href : String(href.pathname ?? "/")));
  }
  return <Link ref={ref} {...props} prefetch={prefetch} href={href} onClick={handleClick} aria-disabled={mode === "hard" ? true : props["aria-disabled"]} />;
});
