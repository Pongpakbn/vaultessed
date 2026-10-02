// Asia/Bangkok date helpers moved to the shared web core
// (src/lib/dates.ts) so the LINE webhook validates dates with the
// exact same code. This shim keeps every existing bot import path
// working — behavior is unchanged.

export * from "@shared/lib/dates";
