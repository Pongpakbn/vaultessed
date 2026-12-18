import { describe, expect, it } from "vitest";
import { displayMerchantName } from "./merchant-name";

describe("displayMerchantName", () => {
  it("shortens a bank description to the merchant", () => {
    expect(displayMerchantName("X2 ENET DESC : จ่ายบิล Kaprao Club NOTE : -")).toBe("Kaprao Club");
    expect(displayMerchantName("X2 ENET DESC : รายการผ่าน INTERNET NOTE : -")).toBe("รายการผ่าน INTERNET");
  });
  it("leaves ordinary names alone and never returns an empty name", () => {
    expect(displayMerchantName("ร้านข้าวแกง")).toBe("ร้านข้าวแกง");
    expect(displayMerchantName("DESC : NOTE : -")).toBe("DESC : NOTE : -");
    expect(displayMerchantName(null)).toBeNull();
  });
});
