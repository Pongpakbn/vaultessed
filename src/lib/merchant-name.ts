/**
 * The name to show for a transaction. Bank statements describe a payment as "X2 ENET DESC : จ่ายบิล Kaprao Club NOTE : -",
 * which is unreadable in a list; show the part that names the place. The stored text is never changed (duplicate
 * detection and category rules read it), and the detail view still shows the full original.
 */
export function displayMerchantName(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const short = raw
    // the page footer an older import glued onto the last row of a page
    .replace(/\s*เอกสารฉบับนี้ออกโดยระบบอัตโนมัติ.*$/, "")
    .replace(/^\s*(?:x\d+\s+)?(?:enet\s+)?desc\s*:\s*/i, "")
    .replace(/\s*note\s*:\s*-?\s*$/i, "")
    .replace(/^จ่ายบิล\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return short || raw.trim() || null;
}
