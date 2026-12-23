"use client";

import { useQuery, type QueryKey } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { sourceStatus, type SourceStatus } from "@/lib/finance-queries";
import { monthToOpen } from "@/lib/payday-cycle";

/**
 * For lists with a ?month= filter: when the current month has no rows and nobody chose a month, open the newest month
 * that has some.
 *
 * `status` is the point of this hook. While the newest month is being looked up it is "loading", and it becomes "ready"
 * only once it is certain there is nothing to show, so a page never says "nothing yet" and then fills up with rows.
 */
export function useNewestMonth<Row>({ monthEmpty, currentMonth, months, incomeDay, setMonth, queryKey, queryFn, dateOf }: {
  /** The month on screen has loaded and holds no row, before search and the other filters. */
  monthEmpty: boolean;
  currentMonth: string;
  /** The months the filter offers ("YYYY-MM-01"); a newer or older one opens "all" instead. */
  months: string[];
  incomeDay: number | null;
  setMonth: (month: string) => void;
  /** Every row of the list. Read only when it is needed, and shared with the pages that already hold it. */
  queryKey: QueryKey;
  queryFn: () => Promise<Row[]>;
  dateOf: (row: Row) => string;
}): { status: SourceStatus; error: Error | null; retry: () => void; movedTo: string | null; pickMonth: (month: string) => void } {
  const hasMonthParam = !!useSearchParams().get("month");
  const [movedTo, setMovedTo] = useState<string | null>(null);
  // Picking the current month in the filter also clears ?month=, the same URL as opening the page from the menu. This
  // tells them apart: a month the user picked stays on screen even when it is empty, until ?month= is set again.
  const [pickedCurrentMonth, setPickedCurrentMonth] = useState(false);
  const [hadMonthParam, setHadMonthParam] = useState(hasMonthParam);
  if (hadMonthParam !== hasMonthParam) {
    setHadMonthParam(hasMonthParam);
    if (hasMonthParam) setPickedCurrentMonth(false);
  }

  const searching = monthEmpty && !hasMonthParam && !pickedCurrentMonth;
  const history = useQuery({ queryKey, queryFn, enabled: searching });
  const rows = history.data;
  const target = useMemo(
    () => searching && rows ? monthToOpen(rows.map(dateOf), currentMonth, months, incomeDay) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dateOf only reads a field of the row
    [searching, rows, currentMonth, months, incomeDay]
  );
  useEffect(() => {
    if (!target) return;
    setMonth(target);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL and the note about it change together
    setMovedTo(target);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setMonth only rewrites the URL
  }, [target]);

  return {
    // With a target the URL is about to change, so the list goes from loading straight to that month's own load.
    status: !searching ? "ready" : target ? "loading" : sourceStatus(history),
    error: searching ? history.error : null,
    retry: () => { void history.refetch({ cancelRefetch: false }); },
    movedTo,
    pickMonth: month => {
      if (month === currentMonth) setPickedCurrentMonth(true);
      setMonth(month);
    },
  };
}
