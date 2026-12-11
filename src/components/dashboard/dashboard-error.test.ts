import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-dashboard-source", () => ({
  CAN_FALLBACK_TO_DASHBOARD_MOCK: false,
  useDashboardSource: () => ({
    mode: "real",
    status: "error",
    monthStart: "2026-09-01",
    data: null,
    loadError: "เชื่อมต่อไม่สำเร็จ",
    switchMonth: vi.fn(),
    retryLoad: vi.fn(),
    switchToMock: vi.fn(),
    switchToReal: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-account-total", () => ({
  useAccountTotal: () => ({ status: "hidden" }),
}));

vi.mock("@/hooks/use-transfer-suggestions", () => ({
  useTransferSuggestions: () => ({ status: "loading" }),
}));

vi.mock("@/components/providers/auth-provider", () => ({
  useAuth: () => ({ authConfigured: true, ready: true, user: null }),
}));

vi.mock("@/components/providers/finance-provider", () => ({
  useFinance: () => ({ profile: { displayName: "ทดสอบ" } }),
}));

import DashboardPage from "@/app/(app)/page";
import { EntryDraftsProvider } from "@/components/providers/entry-drafts-provider";

describe("dashboard load failure", () => {
  it("offers retry without reporting zero money or requesting financial setup", () => {
    const html = renderToStaticMarkup(createElement(EntryDraftsProvider, null, createElement(DashboardPage)));
    expect(html).toContain("โหลดข้อมูลแดชบอร์ดไม่สำเร็จ");
    expect(html).toContain("ลองใหม่");
    expect(html).not.toContain("฿0.00");
    expect(html).not.toContain("ยังไม่ได้ตั้งค่าข้อมูลการเงิน");
    expect(html).not.toContain("ยังไม่มีรายจ่าย");
  });
});
