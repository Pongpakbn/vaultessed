import type { StatementRow } from "./types";

/**
 * Suggests a category for a statement row from words in its description. Everything runs in the browser from this
 * table: no network and no AI. The first group with a matching word wins, so list the narrower groups first. The owner
 * can still change the category after the import (or with a saved rule), and anything unknown stays "อื่น ๆ".
 */
const EXPENSE_WORDS: readonly (readonly [string, readonly string[]])[] = [
  ["อาหาร", ["grabfood", "grab food", "lineman", "line man", "foodpanda", "shopeefood", "7-eleven", "7eleven", "7-11", "kfc", "mcdonald", "starbucks", "amazon cafe", "cafe", "coffee", "คาเฟ่", "กาแฟ", "ร้านอาหาร", "อาหาร", "ข้าว", "ก๋วยเตี๋ยว", "ชาบู", "หมูกระทะ", "ขนม", "เบเกอรี่", "bakery", "pizza", "sushi", "kaprao", "ชานม", "น้ำดื่ม", "น้ำผลไม้"]],
  ["เดินทาง", ["grab", "bolt", "bts", "mrt", "bem", "ทางด่วน", "easy pass", "easypass", "ptt", "ปตท", "shell", "bangchak", "บางจาก", "caltex", "น้ำมัน", "taxi", "แท็กซี่", "airasia", "nok air", "thai lion", "rabbit rewards", "รถไฟ", "บขส"]],
  ["สาธารณูปโภค", ["การไฟฟ้า", "ค่าไฟ", "ประปา", "ค่าน้ำ", "mea", "pea", "pwa", "mwa", "ais", "dtac", "truemove", "true move", "3bb", "ค่าโทรศัพท์", "ค่าอินเทอร์เน็ต", "ค่าเน็ต"]],
  ["สุขภาพ", ["โรงพยาบาล", "hospital", "คลินิก", "clinic", "ร้านยา", "pharmacy", "ฟาร์มาซี", "ทันตกรรม", "dental", "watsons", "boots"]],
  ["บันเทิง", ["netflix", "spotify", "youtube", "disney", "hbo", "major cineplex", "เมเจอร์", "sf cinema", "steam", "playstation", "nintendo", "เกม", "ภาพยนตร์", "คอนเสิร์ต", "ticketmelon"]],
  ["การศึกษา", ["โรงเรียน", "school", "มหาวิทยาลัย", "university", "คอร์ส", "course", "udemy", "ค่าเทอม", "หนังสือ", "kinokuniya", "se-ed", "ศึกษา"]],
  ["ที่อยู่อาศัย", ["ค่าเช่า", "rent", "คอนโด", "condo", "ค่าส่วนกลาง", "หมู่บ้าน", "ผ่อนบ้าน"]],
  ["ช้อปปิ้ง", ["shopee", "ช้อปปี้", "spaylater", "line shopping", "line store", "lazada", "tiktok shop", "tiktokshop", "central", "เซ็นทรัล", "tops", "ท็อปส์", "robinson", "โรบินสัน", "lotus", "โลตัส", "big c", "บิ๊กซี", "makro", "แม็คโคร", "cp axtra", "เซเว่น", "ikea", "uniqlo", "ห้างสรรพสินค้า", "สินค้า"]],
];

const INCOME_WORDS: readonly (readonly [string, readonly string[]])[] = [
  ["เงินเดือน", ["salary", "เงินเดือน", "payroll"]],
  ["ดอกเบี้ย/เงินปันผล", ["interest", "ดอกเบี้ย", "dividend", "เงินปันผล"]],
  ["โบนัส", ["bonus", "โบนัส"]],
];

export function suggestCategory(row: Pick<StatementRow, "description" | "direction">): string {
  const text = row.description.toLowerCase();
  const table = row.direction === "income" ? INCOME_WORDS : row.direction === "expense" ? EXPENSE_WORDS : [];
  return table.find(([, words]) => words.some(word => text.includes(word)))?.[0] ?? "อื่น ๆ";
}
