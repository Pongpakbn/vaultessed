import { selectParser } from "./parsers";
import type { StatementPage, StatementPreview } from "./types";

export const MAX_STATEMENT_BYTES = 20 * 1024 * 1024;
export class StatementPasswordError extends Error {
  constructor() { super("This file needs a password, or the password is wrong. Please try again"); }
}

/** Runs only in the browser. The file/password are never sent to an API. */
export async function readStatementPdf(
  file: File,
  password: string,
  signal: AbortSignal,
  onProgress: (page: number, total: number) => void,
): Promise<StatementPreview & { fingerprint: string }> {
  if (file.size > MAX_STATEMENT_BYTES) throw new Error("The file is larger than 20 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new Error("This file is not a valid PDF");
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const fingerprint = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
  signal.throwIfAborted();
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: bytes, password, useSystemFonts: false, disableFontFace: true, stopAtErrors: true });
  const abort = () => { void task.destroy(); };
  signal.addEventListener("abort", abort, { once: true });
  try {
    signal.throwIfAborted();
    const pdf = await task.promise;
    if (pdf.numPages > 100) throw new Error("Up to 100 pages per file are supported");
    const pages: StatementPage[] = [];
    let itemCount = 0;
    for (let n = 1; n <= pdf.numPages; n++) {
      signal.throwIfAborted();
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      itemCount += content.items.length;
      if (itemCount > 300_000) throw new Error("The file has too much data. Split it and try again");
      pages.push({ number: n, items: content.items.filter(i => "str" in i).map(i => ({ text: i.str, x: i.transform[4], y: i.transform[5], width: i.width })) });
      page.cleanup();
      onProgress(n, pdf.numPages);
    }
    signal.throwIfAborted();
    const preview = selectParser(pages).parse(pages);
    if (preview.rows.length > 2000) throw new Error("Up to 2,000 entries per file are supported. Split the file and try again");
    return { ...preview, fingerprint };
  } catch (error) {
    if (error instanceof pdfjs.PasswordException) throw new StatementPasswordError();
    throw error;
  } finally {
    signal.removeEventListener("abort", abort);
    await task.destroy();
  }
}
