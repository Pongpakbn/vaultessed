import type { Metadata } from "next";

import { CalendarContent } from "@/components/calendar/calendar-content";

export const metadata: Metadata = {
  title: "Calendar",
};

// ?month=3&year=2026&date=2026-03-10 open a given month and day. The calendar only reads: entries come from imported statements.
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string; date?: string }>;
}) {
  const params = await searchParams;
  return (
    <CalendarContent
      initialYear={Number(params.year) || undefined}
      initialMonth={Number(params.month) || undefined}
      initialDate={params.date}
    />
  );
}
