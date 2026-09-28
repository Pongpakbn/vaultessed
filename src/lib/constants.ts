// Single source of truth for categories and option lists used across the app.
// Display text is Thai; do not duplicate these strings elsewhere.

export const CATEGORIES = [
  "อาหาร",
  "เดินทาง",
  "ช้อปปิ้ง",
  "บิล",
  "สุขภาพ",
  "บันเทิง",
  "การศึกษา",
  "ที่อยู่อาศัย",
  "อื่น ๆ",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const PAYMENT_METHODS = [
  "เงินสด",
  "บัตรเดบิต",
  "บัตรเครดิต",
  "โอนเงิน",
  "กระเป๋าเงินดิจิทัล",
] as const;

export const INCOME_TYPES = [
  "เงินเดือน",
  "โบนัส",
  "ฟรีแลนซ์",
  "ขายของ",
  "ดอกเบี้ย/เงินปันผล",
  "อื่น ๆ",
] as const;
