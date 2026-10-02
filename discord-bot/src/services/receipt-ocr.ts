// Receipt OCR moved to the shared web core
// (src/lib/ocr/receipt-ocr.ts) so the LINE webhook reads receipt
// images through the exact same orchestrator, provider interface and
// "ห้ามเดา" normalization rules. This shim keeps every existing bot
// import path working — behavior is unchanged.

export * from "@shared/lib/ocr/receipt-ocr";
