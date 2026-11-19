import { toast, type ToastTone } from "@pongpakbn/ui";

type NotifyOptions = {
  /** A repeat with the same id replaces the toast on screen instead of stacking a copy. */
  id?: string;
};

/** Toasts still on screen, by the caller's id, so a repeat can replace its predecessor. */
const shown = new Map<string, () => void>();

function show(tone: ToastTone, message: string, duration: number, id?: string): void {
  if (id) shown.get(id)?.();
  const handle = toast({ tone, title: message, duration });
  if (id) shown.set(id, handle.dismiss);
}

/** Toasts for the result of an action. Field errors and load failures stay inline. */
export const notify = {
  success(message: string, { id }: NotifyOptions = {}): void {
    show("success", message, 3000, id);
  },
  info(message: string, { id }: NotifyOptions = {}): void {
    show("info", message, 4000, id);
  },
  error(message: string, { id }: NotifyOptions = {}): void {
    show("danger", message, 6000, id);
  },
};
