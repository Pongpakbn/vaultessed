import { toast } from "sonner";

type NotifyOptions = {
  /** A repeat with the same id replaces the toast on screen instead of stacking a copy. */
  id?: string;
};

/** Toasts for the result of an action. Field errors and load failures stay inline. */
export const notify = {
  success(message: string, { id }: NotifyOptions = {}): void {
    toast.success(message, { id, duration: 3000 });
  },
  info(message: string, { id }: NotifyOptions = {}): void {
    toast.info(message, { id, duration: 4000 });
  },
  error(message: string, { id }: NotifyOptions = {}): void {
    toast.error(message, { id, duration: 6000, closeButton: true });
  },
};
