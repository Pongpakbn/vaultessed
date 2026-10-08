import { describe, expect, it } from "vitest";

import { parseCsv } from "@/lib/csv";
import {
  candidateDateRange,
  classifyRows,
  extractRows,
  guessCategory,
  guessIncomeType,
  guessMapping,
  importHash,
  parseAmount,
  parseDate,
  summarize,
  withChoice,
  type ColumnMapping,
  type Direction,
  type ExistingTransaction,
  type ExtractedRow,
} from "./expense-import-core";

const TODAY = "2026-10-08";
const SIGNED: ColumnMapping = {
  date: 0,
  description: 1,
  amount: { kind: "signed", column: 2 },
};

function candidates(rows: ExtractedRow[]) {
  return rows.filter((r) => r.kind === "candidate");
}

function existing(
  date: string,
  amount: number,
  id = date,
  direction: Direction = "expense"
): ExistingTransaction {
  return { id, direction, amount, date, label: "LINE", source: "line_text" };
}

describe("guessMapping", () => {
  it("reads a Thai bank statement as debit/credit and skips the balance column", () => {
    const headers = ["วันที่", "เวลา", "รายการ", "ถอนเงิน", "ฝากเงิน", "ยอดคงเหลือ", "ช่องทาง", "รายละเอียด"];
    expect(guessMapping(headers)).toEqual({
      date: 0,
      description: 7,
      amount: { kind: "split", debit: 3, credit: 4 },
    });
  });

  it("reads an English sheet with one signed amount column", () => {
    expect(guessMapping(["Date", "Description", "Balance", "Amount"])).toEqual({
      date: 0,
      description: 1,
      amount: { kind: "signed", column: 3 },
    });
  });

  it("does not take the running balance for the amount", () => {
    expect(guessMapping(["วันที่", "รายการ", "ยอดคงเหลือ", "ยอดเงิน"]).amount).toEqual({
      kind: "signed",
      column: 3,
    });
  });
});

describe("parseDate", () => {
  it("converts Buddhist Era years, four or two digits", () => {
    expect(parseDate("08/10/2569")).toBe("2026-10-08");
    expect(parseDate("2569-10-08")).toBe("2026-10-08");
    expect(parseDate("08/10/69")).toBe("2026-10-08");
  });

  it("reads Common Era DD/MM/YY and ISO, ignoring a trailing time", () => {
    expect(parseDate("8/10/26")).toBe("2026-10-08");
    expect(parseDate("2026-10-08")).toBe("2026-10-08");
    expect(parseDate("08/10/2026 14:05")).toBe("2026-10-08");
  });

  it("is day-first and rejects dates that do not exist", () => {
    expect(parseDate("02/03/2026")).toBe("2026-03-02");
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("13/13/2026")).toBeNull();
    expect(parseDate("เมื่อวาน")).toBeNull();
  });
});

describe("parseAmount", () => {
  it("strips separators and the baht sign, and reads parentheses as negative", () => {
    expect(parseAmount("1,250.50")).toBe(1250.5);
    expect(parseAmount("฿-89")).toBe(-89);
    expect(parseAmount(" -฿ 1,000 ")).toBe(-1000);
    expect(parseAmount("(120.00)")).toBe(-120);
  });

  it("returns null for empty or unreadable text", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("12a")).toBeNull();
    expect(parseAmount("1.2.3")).toBeNull();
  });
});

describe("extractRows", () => {
  it("keeps a quoted comma inside the description", () => {
    const table = parseCsv('date,desc,amount\n2026-10-01,"7-11, สาขา 2",-45\n');
    expect(extractRows(table, SIGNED, "negative_is_expense", TODAY)).toEqual([
      expect.objectContaining({ kind: "candidate", description: "7-11, สาขา 2", amount: 45 }),
    ]);
  });

  it("treats negatives as expenses and positives as incomes by default, flipped by the sign toggle", () => {
    const table = { headers: [], rows: [["2026-10-01", "ข้าว", "-60"], ["2026-10-01", "เงินเดือน", "30000"]] };
    expect(extractRows(table, SIGNED, "negative_is_expense", TODAY)).toEqual([
      expect.objectContaining({ kind: "candidate", direction: "expense", amount: 60, category: "อื่น ๆ" }),
      expect.objectContaining({ kind: "candidate", direction: "income", amount: 30000, incomeType: "เงินเดือน" }),
    ]);
    const flipped = extractRows(table, SIGNED, "positive_is_expense", TODAY);
    expect(flipped[0]).toMatchObject({ kind: "candidate", direction: "income", amount: 60 });
    expect(flipped[1]).toMatchObject({ kind: "candidate", direction: "expense", amount: 30000 });
  });

  it("splits debit (expense) from credit (income) and skips zero rows", () => {
    const mapping: ColumnMapping = { date: 0, description: 1, amount: { kind: "split", debit: 2, credit: 3 } };
    const table = {
      headers: [],
      rows: [
        ["01/10/2569", "Shopee", "1,200.00", ""],
        ["02/10/2569", "ดอกเบี้ยเงินฝาก", "", "12.50"],
        ["03/10/2569", "ค่าธรรมเนียม", "0.00", ""],
      ],
    };
    const rows = extractRows(table, mapping, "negative_is_expense", TODAY);
    expect(rows[0]).toMatchObject({
      kind: "candidate",
      direction: "expense",
      date: "2026-10-01",
      amount: 1200,
      category: "ช้อปปิ้ง",
    });
    expect(rows[1]).toMatchObject({
      kind: "candidate",
      direction: "income",
      date: "2026-10-02",
      amount: 12.5,
      incomeType: "ดอกเบี้ย/เงินปันผล",
    });
    expect(rows[2]).toMatchObject({ kind: "skipped", reason: "zero" });
  });

  it("applies the amount checks to incomes too", () => {
    const table = { headers: [], rows: [["2026-10-01", "a", "10000001"], ["2026-10-01", "a", "1.005"]] };
    expect(extractRows(table, SIGNED, "negative_is_expense", TODAY).map((r) => r.kind)).toEqual([
      "invalid",
      "invalid",
    ]);
  });

  it("marks unreadable, future and over-precise rows invalid", () => {
    const table = {
      headers: [],
      rows: [
        ["?", "a", "-1"],
        ["2026-10-01", "a", "abc"],
        ["2026-10-10", "a", "-1"],
        ["2026-10-01", "a", "-1.005"],
      ],
    };
    expect(extractRows(table, SIGNED, "negative_is_expense", TODAY).map((r) => r.kind)).toEqual([
      "invalid",
      "invalid",
      "invalid",
      "invalid",
    ]);
  });

  it("numbers identical rows so both import, and re-reading the file gives the same keys", () => {
    const text = "d,desc,a\n2026-10-01,Coffee,-55\n2026-10-01,Taxi,-80\n2026-10-01,coffee ,-55\n";
    const first = candidates(extractRows(parseCsv(text), SIGNED, "negative_is_expense", TODAY));
    expect(first.map((r) => r.hashKey)).toEqual([
      "2026-10-01|55.00|coffee|0",
      "2026-10-01|80.00|taxi|0",
      "2026-10-01|55.00|coffee|1",
    ]);
    const again = candidates(extractRows(parseCsv(text), SIGNED, "negative_is_expense", TODAY));
    expect(again.map((r) => r.hashKey)).toEqual(first.map((r) => r.hashKey));
  });

  // Files imported before incomes existed were hashed with this exact
  // expense key; changing it would import them a second time.
  it("keeps the expense hash key format and gives incomes a prefixed key with their own count", () => {
    const table = {
      headers: [],
      rows: [
        ["2026-10-01", "X", "55"],
        ["2026-10-01", "X", "-55"],
        ["2026-10-01", "X", "55"],
        ["2026-10-01", "X", "-55.5"],
      ],
    };
    expect(candidates(extractRows(table, SIGNED, "negative_is_expense", TODAY)).map((r) => r.hashKey)).toEqual([
      "income|2026-10-01|55.00|x|0",
      "2026-10-01|55.00|x|0",
      "income|2026-10-01|55.00|x|1",
      "2026-10-01|55.50|x|0",
    ]);
  });

  it("trims an expense description to the merchant limit and an income one to the note limit", () => {
    const long = "ก".repeat(250);
    const rows = candidates(
      extractRows({ headers: [], rows: [["2026-10-01", long, "-1"], ["2026-10-01", long, "1"]] }, SIGNED, "negative_is_expense", TODAY)
    );
    expect(rows.map((r) => r.description.length)).toEqual([100, 200]);
  });
});

describe("candidateDateRange", () => {
  it("pads the expense and income dates by one day on each side, ignoring zero rows", () => {
    const table = {
      headers: [],
      rows: [["2026-10-05", "a", "-1"], ["2026-09-30", "b", "-1"], ["2026-11-01", "c", "5"], ["2026-12-01", "d", "0"]],
    };
    expect(candidateDateRange(extractRows(table, SIGNED, "negative_is_expense", "2026-12-31"))).toEqual({
      from: "2026-09-29",
      to: "2026-11-02",
    });
    expect(candidateDateRange([])).toBeNull();
  });
});

describe("classifyRows", () => {
  const fileRows = (date: string, amount: string) =>
    extractRows({ headers: [], rows: [[date, "Coffee", amount]] }, SIGNED, "negative_is_expense", TODAY);

  it("flags the same amount within ±1 day as a duplicate, excluded by default", () => {
    for (const day of ["2026-10-04", "2026-10-05", "2026-10-06"]) {
      const [row] = classifyRows(fileRows("2026-10-05", "-55"), [existing(day, 55)]);
      expect(row).toMatchObject({ kind: "duplicate", include: false, match: { date: day } });
    }
  });

  it("matches incomes against incomes and expenses against expenses only", () => {
    const rows = extractRows(
      { headers: [], rows: [["2026-10-05", "salary", "15000"], ["2026-10-05", "rent", "-15000"]] },
      SIGNED,
      "negative_is_expense",
      TODAY
    );
    const income = existing("2026-10-05", 15000, "inc", "income");
    expect(classifyRows(rows, [income]).map((r) => (r.kind === "duplicate" ? r.match.id : r.kind))).toEqual([
      "inc",
      "ready",
    ]);
    const expense = existing("2026-10-05", 15000, "exp", "expense");
    expect(classifyRows(rows, [expense]).map((r) => (r.kind === "duplicate" ? r.match.id : r.kind))).toEqual([
      "ready",
      "exp",
    ]);
  });

  it("includes a ready income by default", () => {
    const [row] = classifyRows(fileRows("2026-10-05", "500"), []);
    expect(row).toMatchObject({ kind: "ready", direction: "income", include: true, incomeType: "อื่น ๆ" });
  });

  it("keeps a row ready two days away or at a different amount", () => {
    expect(classifyRows(fileRows("2026-10-05", "-55"), [existing("2026-10-07", 55)])[0]).toMatchObject({
      kind: "ready",
      include: true,
    });
    expect(classifyRows(fileRows("2026-10-05", "-55"), [existing("2026-10-05", 56)])[0].kind).toBe("ready");
  });

  it("lets one recorded expense absorb only one of two identical file rows", () => {
    const rows = extractRows(
      { headers: [], rows: [["2026-10-05", "Coffee", "-55"], ["2026-10-05", "Coffee", "-55"]] },
      SIGNED,
      "negative_is_expense",
      TODAY
    );
    expect(classifyRows(rows, [existing("2026-10-05", 55)]).map((r) => r.kind)).toEqual([
      "duplicate",
      "ready",
    ]);
  });

  it("prefers the same-day match so a neighbour stays free for the next row", () => {
    const rows = extractRows(
      { headers: [], rows: [["2026-10-05", "a", "-55"], ["2026-10-06", "b", "-55"]] },
      SIGNED,
      "negative_is_expense",
      TODAY
    );
    const result = classifyRows(rows, [existing("2026-10-06", 55, "x"), existing("2026-10-05", 55, "y")]);
    expect(result.map((r) => (r.kind === "duplicate" ? r.match.id : r.kind))).toEqual(["y", "x"]);
  });

  it("summarizes what will be imported per direction", () => {
    const rows = extractRows(
      {
        headers: [],
        rows: [
          ["2026-10-05", "a", "-10"],
          ["2026-10-05", "b", "-20"],
          ["2026-10-05", "c", "30"],
          ["2026-10-05", "e", "0"],
          ["?", "d", "1"],
        ],
      },
      SIGNED,
      "negative_is_expense",
      TODAY
    );
    expect(summarize(classifyRows(rows, [existing("2026-10-05", 20)]))).toEqual({
      included: { expense: 1, income: 1 },
      duplicates: 1,
      skipped: 2,
    });
  });
});

describe("withChoice", () => {
  const [expense, income] = classifyRows(
    extractRows({ headers: [], rows: [["2026-10-05", "a", "-10"], ["2026-10-05", "b", "10"]] }, SIGNED, "negative_is_expense", TODAY),
    []
  );

  it("applies a choice made for the row's direction", () => {
    expect(withChoice(expense, { include: false, direction: "expense", category: "บิล" })).toMatchObject({
      include: false,
      category: "บิล",
    });
    expect(withChoice(income, { include: true, direction: "income", incomeType: "โบนัส" })).toMatchObject({
      include: true,
      incomeType: "โบนัส",
    });
  });

  it("ignores a choice made for the other direction", () => {
    expect(withChoice(income, { include: false, direction: "expense", category: "บิล" })).toBe(income);
  });
});

describe("guessCategory", () => {
  it("matches keywords, food delivery before rides, else the other category", () => {
    expect(guessCategory("GRABFOOD *ร้านข้าว")).toBe("อาหาร");
    expect(guessCategory("Grab ride")).toBe("เดินทาง");
    expect(guessCategory("โอนเงินให้ สมชาย")).toBe("อื่น ๆ");
  });
});

describe("guessIncomeType", () => {
  it("matches salary, bonus and interest keywords, else the other type", () => {
    expect(guessIncomeType("เงินเดือน ต.ค.")).toBe("เงินเดือน");
    expect(guessIncomeType("PAYROLL ACME CO")).toBe("เงินเดือน");
    expect(guessIncomeType("Year-end Bonus")).toBe("โบนัส");
    expect(guessIncomeType("ดอกเบี้ยเงินฝาก")).toBe("ดอกเบี้ย/เงินปันผล");
    expect(guessIncomeType("DIVIDEND SET50")).toBe("ดอกเบี้ย/เงินปันผล");
    expect(guessIncomeType("รับโอนจาก สมชาย")).toBe("อื่น ๆ");
  });
});

describe("importHash", () => {
  it("is the SHA-256 hex of the key", async () => {
    expect(await importHash("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });
});
