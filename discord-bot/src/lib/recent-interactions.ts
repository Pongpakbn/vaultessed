// Duplicate interaction guard.
//
// Discord does not redeliver interactions today, but a process-level
// guard is cheap insurance against double handling (webhook retries,
// future component replays, dispatcher bugs). An expense written twice
// is the worst possible outcome, so we remember every interaction id
// for its lifetime (interactions are valid for ~15 minutes).

const INTERACTION_TTL_MS = 15 * 60 * 1000;

const seen = new Map<string, number>();

function prune(now: number): void {
  for (const [id, seenAt] of seen) {
    if (now - seenAt > INTERACTION_TTL_MS) seen.delete(id);
  }
}

/** Records the id and reports whether it was already handled. */
export function isDuplicateInteraction(id: string): boolean {
  const now = Date.now();
  prune(now);
  if (seen.has(id)) return true;
  seen.set(id, now);
  return false;
}
