"use client";
import { useSearchParams } from "next/navigation";

/** Filters are part of browser history, so Back and shared links restore them. */
export function useQueryFilter<T extends string>(key: string, fallback: T): [T, (value: T) => void] {
  const params = useSearchParams();
  const value = (params.get(key) || fallback) as T;
  function setValue(next: T) {
    const query = new URLSearchParams(window.location.search);
    if (next === fallback || !next) query.delete(key);
    else query.set(key, next);
    const search = query.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`);
  }
  return [value, setValue];
}
