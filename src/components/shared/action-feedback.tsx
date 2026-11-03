import { CircleCheck } from "lucide-react";

/** Persistent feedback beside the updated list, in addition to its toast. */
export function ActionFeedback({ message }: { message: string }) {
  if (!message) return null;
  return <div role="status" className="mb-4 flex items-center gap-2 rounded-lg bg-success-soft p-3 text-sm text-success-strong"><CircleCheck className="size-4 shrink-0" />{message}</div>;
}
