import { scbParser } from "./scb";
import type { StatementPage, StatementParser } from "./types";

/** Every bank the importer reads. Add a parser here to support another bank. */
export const PARSERS: readonly StatementParser[] = [scbParser];

/**
 * The one parser whose `detect` accepts the document. No match, or more than one, is an error: guessing the
 * bank could read the columns wrong, so an ambiguous file is treated as unsupported.
 */
export function selectParser(pages: StatementPage[], parsers: readonly StatementParser[] = PARSERS): StatementParser {
  if (pages.every(page => page.items.every(item => !item.text.trim()))) throw new Error("This file has no readable text. It may be a scan. Use the original PDF from your bank’s app");
  const matches = parsers.filter(parser => parser.detect(pages));
  if (matches.length !== 1) throw new Error("Statements from this bank are not supported yet. Supported now: " + parsers.map(parser => parser.bank).join(", "));
  return matches[0];
}
