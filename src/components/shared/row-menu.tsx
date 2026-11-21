"use client";

import { MoreHorizontalIcon } from "@pongpakbn/icons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@pongpakbn/ui";

import { Button } from "@/components/ui/button";

export type RowMenuItem = {
  label: string;
  onSelect: () => void;
  icon?: React.ReactNode;
  /** Danger styling, drawn last after a separator. The action itself must still confirm. */
  destructive?: boolean;
  disabled?: boolean;
};

/**
 * The "…" menu for a table row or card: secondary actions (history, edit, delete) live here so a
 * row shows at most one primary button next to it. `label` names the row for screen readers,
 * e.g. "ตัวเลือกของบิล Netflix".
 */
export function RowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  const regular = items.filter(item => !item.destructive);
  const destructive = items.filter(item => item.destructive);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} onClick={event => event.stopPropagation()}>
          <MoreHorizontalIcon className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {regular.map(item => (
          <DropdownMenuItem key={item.label} icon={item.icon} disabled={item.disabled} onSelect={item.onSelect}>{item.label}</DropdownMenuItem>
        ))}
        {regular.length && destructive.length ? <DropdownMenuSeparator /> : null}
        {destructive.map(item => (
          <DropdownMenuItem key={item.label} icon={item.icon} disabled={item.disabled} destructive onSelect={item.onSelect}>{item.label}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
