import { describe, expect, it } from "vitest";

import { parseCsv } from "@/lib/csv";
import {
  candidateDateRange,
  classifyRows,
  extractRows,
  guessCategory,
  guessMapping,
  importHash,
  parseAmount,
  parseDate,
  summarize,
  type ColumnMapping,
  type ExistingExpense,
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

function existing(expenseDate: string, amount: number, id = expenseDate): ExistingExpense {
  return { id, amount, expenseDate, merchantName: "LINE", source: "line_text" };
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

  it("treats negatives as expenses by default and flips with the sign toggle", () => {
    const table = { headers: [], rows: [["2026-10-01", "ข้าว", "-60"], ["2026-10-01", "เงินเดือน", "30000"]] };
    expect(extractRows(table, SIGNED, "negative_is_expense", TODAY).map((r) => r.kind)).toEqual([
      "candidate",
      "skipped",
    ]);
    const flipped = extractRows(table, SIGNED, "positive_is_expense", TODAY);
    expect(flipped[0]).toMatchObject({ kind: "skipped", reason: "income", amount: 60 });
    expect(flipped[1]).toMatchObject({ kind: "candidate", amount: 30000 });
  });

  it("splits debit (expense) from credit (income) and skips zero rows", () => {
    const mapping: ColumnMapping = { date: 0, description: 1, amount: { kind: "split", debit: 2, credit: 3 } };
    const table = {
      headers: [],
      rows: [
        ["01/10/2569", "Shopee", "1,200.00", ""],
        ["02/10/2569", "โอนเข้า", "", "500.00"],
        ["03/10/2569", "ค่าธรรมเนียม", "0.00", ""],
      ],
    };
    const rows = extractRows(table, mapping, "negative_is_expense", TODAY);
    expect(rows[0]).toMatchObject({ kind: "candidate", expenseDate: "2026-10-01", amount: 1200 });
    expect(rows[1]).toMatchObject({ kind: "skipped", reason: "income" });
    expect(rows[2]).toMatchObject({ kind: "skipped", reason: "zero" });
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

  it("does not count skipped rows toward the occurrence index", () => {
    const table = {
      headers: [],
      rows: [["2026-10-01", "x", "55"], ["2026-10-01", "x", "-55"]],
    };
    const [row] = candidates(extractRows(table, SIGNED, "negative_is_expense", TODAY));
    expect(row.hashKey).toBe("2026-10-01|55.00|x|0");
  });
});

describe("candidateDateRange", () => {
  it("pads the candidate dates by one day on each side", () => {
    const table = { headers: [], rows: [["2026-10-05", "a", "-1"], ["2026-09-30", "b", "-1"], ["2026-12-01", "c", "5"]] };
    expect(candidateDateRange(extractRows(table, SIGNED, "negative_is_expense", "2026-12-31"))).toEqual({
      from: "2026-09-29",
      to: "2026-10-06",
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
      expect(row).toMatchObject({ kind: "duplicate", include: false, match: { expenseDate: day } });
    }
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

  it("summarizes what will be imported", () => {
    const rows = extractRows(
      {
        headers: [],
        rows: [["2026-10-05", "a", "-10"], ["2026-10-05", "b", "-20"], ["2026-10-05", "c", "30"], ["?", "d", "1"]],
      },
      SIGNED,
      "negative_is_expense",
      TODAY
    );
    expect(summarize(classifyRows(rows, [existing("2026-10-05", 20)]))).toEqual({
      included: 1,
      duplicates: 1,
      skipped: 2,
    });
  });
});

describe("guessCategory", () => {
  it("matches keywords, food delivery before rides, else the other category", () => {
    expect(guessCategory("GRABFOOD *ร้านข้าว")).toBe("อาหาร");
    expect(guessCategory("Grab ride")).toBe("เดินทาง");
    expect(guessCategory("โอนเงินให้ สมชาย")).toBe("อื่น ๆ");
  });
});

describe("importHash", () => {
  it("is the SHA-256 hex of the key", async () => {
    expect(await importHash("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });
});
