import { CheckCircleIcon } from "@pongpakbn/icons";

/** Persistent feedback beside the updated list, in addition to its toast. */
export function ActionFeedback({ message }: { message: string }) {
  if (!message) return null;
  return <div role="status" className="mb-4 flex items-center gap-2 rounded-container-sm bg-feedback-success-background p-3 text-sm text-feedback-success-foreground"><CheckCircleIcon className="size-4 shrink-0" />{message}</div>;
}
