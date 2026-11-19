"use client";

import { CalendarIcon } from "@pongpakbn/icons";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

function toLocalDate(iso: string): Date | undefined {
  const [year, month, day] = iso.split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day) : undefined;
}

function toISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * A date field that reads and writes an ISO `YYYY-MM-DD` string, shown in
 * Thai with a Buddhist-era year (15 ก.ย. 2569) and picked from a calendar.
 */
export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "เลือกวันที่",
  className,
  ...aria
}: {
  id?: string;
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const [open, setOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const selected = toLocalDate(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            variant="outline"
            className={cn(
              "w-full justify-between border-control-border bg-transparent px-2.5 font-normal hover:bg-transparent aria-expanded:bg-transparent",
              !selected && "text-text-secondary",
              className
            )}
            {...aria}
          />
        }
      >
        {selected ? formatDate(value) : placeholder}
        <CalendarIcon className="text-text-secondary" />
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        align="start"
        className="w-auto p-0"
        initialFocus={() =>
          contentRef.current?.querySelector<HTMLElement>("td button[tabindex='0']") ?? true
        }
      >
        <Calendar
          mode="single"
          required
          selected={selected}
          defaultMonth={selected}
          onSelect={(date) => {
            onChange(toISODate(date));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
