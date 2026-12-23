import { describe, expect, it } from "vitest";
import { CATEGORIES, INCOME_TYPES } from "@/lib/constants";
import { suggestCategory } from "./suggest-category";

const expense = (description: string) => suggestCategory({ description, direction: "expense" });

describe("suggestCategory", () => {
  it("maps well-known merchants to categories", () => {
    expect(expense("X2 ENET DESC : จ่ายบิล Shopee NOTE : -")).toBe("ช้อปปิ้ง");
    expect(expense("GrabFood order")).toBe("อาหาร");
    expect(expense("Grab ride")).toBe("เดินทาง");
    expect(expense("X2 ENET DESC : จ่ายบิล QR Payment at BTS NOTE : -")).toBe("เดินทาง");
    expect(expense("Netflix.com")).toBe("บันเทิง");
  });
  it("does not let a bare water word steal utilities and fuel", () => {
    expect(expense("ค่าน้ำประปา")).toBe("สาธารณูปโภค");
    expect(expense("ค่าน้ำ")).toBe("สาธารณูปโภค");
    expect(expense("น้ำมัน PTT")).toBe("เดินทาง");
    expect(expense("น้ำมันเชื้อเพลิง")).toBe("เดินทาง");
    expect(expense("น้ำดื่ม")).toBe("อาหาร");
  });
  it("knows common statement merchants", () => {
    expect(expense("LINE MAN Wongnai")).toBe("อาหาร");
    expect(expense("7-ELEVEN")).toBe("อาหาร");
    expect(expense("Shopee")).toBe("ช้อปปิ้ง");
    expect(expense("ช้อปปี้ เพย์")).toBe("ช้อปปิ้ง");
    expect(expense("SPayLater")).toBe("ช้อปปิ้ง");
    expect(expense("LINE SHOPPING")).toBe("ช้อปปิ้ง");
  });
  it("leaves unknown merchants in Other and never suggests for rows of unknown direction", () => {
    expect(expense("X2 ENET DESC : รายการผ่าน INTERNET NOTE : -")).toBe("อื่น ๆ");
    expect(suggestCategory({ description: "Shopee", direction: "unknown" })).toBe("อื่น ๆ");
  });
  it("only returns categories the importer accepts", () => {
    for (const text of ["shopee", "grab", "ais", "hospital", "netflix", "school", "rent", "kfc", "zzz"]) {
      expect(CATEGORIES as readonly string[]).toContain(expense(text));
    }
    expect(INCOME_TYPES as readonly string[]).toContain(suggestCategory({ description: "salary", direction: "income" }));
    expect(suggestCategory({ description: "transfer from friend", direction: "income" })).toBe("อื่น ๆ");
  });
});
