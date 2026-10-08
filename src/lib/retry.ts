const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `task`, and again after each delay while it keeps failing.
 * Rethrows the last error once the delays run out.
 */
export async function withRetries<T>(
  task: () => Promise<T>,
  delaysMs: readonly number[],
  sleep: (ms: number) => Promise<void> = wait
): Promise<T> {
  for (const delay of delaysMs) {
    try {
      return await task();
    } catch {
      await sleep(delay);
    }
  }
  return task();
}
