// The database stores categories, payment methods and income types in Thai (its CHECK constraints list these exact
// values, and the chat bot writes them too), so the app keeps saving the Thai value and only translates it for display.

import type { CATEGORIES, INCOME_TYPES, PAYMENT_METHODS } from "@/lib/constants";

type StoredValue = (typeof CATEGORIES)[number] | (typeof PAYMENT_METHODS)[number] | (typeof INCOME_TYPES)[number];

const LABELS: Record<StoredValue, string> = {
  "อาหาร": "Food",
  "เดินทาง": "Transport",
  "ช้อปปิ้ง": "Shopping",
  "สาธารณูปโภค": "Utilities",
  "สุขภาพ": "Health",
  "บันเทิง": "Entertainment",
  "การศึกษา": "Education",
  "ที่อยู่อาศัย": "Housing",
  "อื่น ๆ": "Other",
  "เงินสด": "Cash",
  "บัตรเดบิต": "Debit card",
  "บัตรเครดิต": "Credit card",
  "โอนเงิน": "Bank transfer",
  "กระเป๋าเงินดิจิทัล": "E-wallet",
  "เงินเดือน": "Salary",
  "โบนัส": "Bonus",
  "ฟรีแลนซ์": "Freelance",
  "ขายของ": "Sales",
  "ดอกเบี้ย/เงินปันผล": "Interest/dividends",
};

/** English label of a stored category, payment method or income type. A value typed by the user is shown as it is. */
export const storedLabel = (value: string): string => Object.hasOwn(LABELS, value) ? LABELS[value as StoredValue] : value;

const BILL_NOTE = /^จ่ายบิลประจำ งวด (\d{4}-\d{2}-\d{2})$/;
const REFUND_NOTE = /^เงินคืนจาก (.+)$/;

/**
 * Notes the database writes by itself, in English. Only for reading: an edit form must show the stored note, because the
 * database reads the due date back out of the Thai text (migration 032).
 */
export function displayNote(note: string): string {
  const billDueDate = note.match(BILL_NOTE)?.[1];
  if (billDueDate) return `Bill payment due ${billDueDate}`;
  const refundOf = note.match(REFUND_NOTE)?.[1];
  return refundOf ? `Refund from ${refundOf}` : note;
}
