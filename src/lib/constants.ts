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

export type IncomeType = (typeof INCOME_TYPES)[number];

/** ขีดจำกัดยอดเงินต่อรายการ — เดียวกับฝั่งแชท (expense-input-core). */
export const MAX_TRANSACTION_AMOUNT = 10_000_000;

/** ความยาวสูงสุดของชื่อร้านค้าและหมายเหตุ ใช้ทั้งเว็บและแชท */
export const MAX_MERCHANT_LENGTH = 100;
export const MAX_NOTE_LENGTH = 200;

/** จำนวนรูปสลิปที่บอท LINE อ่านต่อการส่งหนึ่งครั้ง ใบที่เกินไม่ถูกดาวน์โหลดหรืออ่าน */
export const MAX_SLIPS_PER_SEND = 5;

/**
 * ยอดการตั้งค่าการเงิน (ยอดปัจจุบัน/เงินสำรอง) อนุญาตสูงกว่ารายการ
 * ปกติ แต่ต้องอยู่ใต้ขีด numeric(12,2) ของคอลัมน์ ไม่เช่นนั้น Postgres
 * จะปฏิเสธแล้วถูกแปลงข้อความเป็น "เชื่อมต่อฐานข้อมูลไม่สำเร็จ"
 */
export const MAX_SETTINGS_AMOUNT = 999_999_999;
