"use client";
import { PlusIcon } from "@pongpakbn/icons";
import { LockedLink as Link } from "@/components/layout/navigation-lock";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { addActions, isActivePath, MOBILE_TABS, type AddAction, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

function Tab({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActivePath(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-xs transition-colors",
        active ? "font-semibold text-text-primary" : "text-text-secondary"
      )}
    >
      <item.icon className="size-5" aria-hidden="true" />
      {item.label}
    </Link>
  );
}

const ADD_BUTTON_CLASS = "-mt-5 flex size-14 items-center justify-center rounded-container-md bg-action-primary-default text-action-primary-foreground shadow-overlay";

/** The raised + in the middle of the bar: a link when the page has one thing to add, else a list to choose from. */
function AddButton({ actions }: { actions: AddAction[] }) {
  const [open, setOpen] = useState(false);
  const icon = <PlusIcon className="size-6" aria-hidden="true" />;
  if (actions.length === 1) {
    return <Link href={actions[0].href} aria-label={actions[0].label} className={ADD_BUTTON_CLASS}>{icon}</Link>;
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label="Add" className={ADD_BUTTON_CLASS}>{icon}</button>
      </DialogTrigger>
      {/* No description: the two choices say what they do. */}
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Add</DialogTitle>
        </DialogHeader>
        {actions.map((action, index) => (
          <Link key={action.href} href={action.href} onClick={() => setOpen(false)} className={buttonVariants({ variant: index === 0 ? "default" : "outline" })}>
            {action.label}
          </Link>
        ))}
      </DialogContent>
    </Dialog>
  );
}

export function MobileNavigation() {
  const pathname = usePathname();
  const [left, right] = [MOBILE_TABS.slice(0, 2), MOBILE_TABS.slice(2)];
  return <>
    <nav className="fixed inset-x-0 bottom-0 z-sticky border-t bg-surface-card lg:hidden" aria-label="Main mobile menu" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="grid grid-cols-5 items-start">
        {left.map(item => <Tab key={item.href} item={item} pathname={pathname} />)}
        <div className="flex justify-center">
          <AddButton actions={addActions(pathname)} />
        </div>
        {right.map(item => <Tab key={item.href} item={item} pathname={pathname} />)}
      </div>
    </nav>
  </>;
}
