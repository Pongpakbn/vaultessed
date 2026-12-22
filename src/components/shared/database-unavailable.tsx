import Link from "next/link";

/** A terminal state, rather than a loader, when this installation has no database. */
export function DatabaseUnavailable() {
  return <div role="status" className="space-y-2 rounded-container-sm bg-feedback-warning-background p-4 text-sm text-feedback-warning-foreground">
    <p className="font-medium">This site is not ready to use real data yet</p>
    <p>Only sample data is available for now. Signing up, resetting a password and saving settings do not work yet</p>
    <Link href="/" className="inline-flex min-h-11 items-center underline">Back to overview</Link>
  </div>;
}
