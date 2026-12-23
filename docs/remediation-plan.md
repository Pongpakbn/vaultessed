# แผนแก้ไขและปรับปรุง vaultessed

ที่มา: ผลทดสอบใช้งานจริงในฐานะผู้ใช้ (Desktop 1440x900, Mobile 390x844) ร่วมกับการตรวจโค้ด แบ่งเป็น 3 ระยะ ตรวจรับทีละระยะ

## การตัดสินใจที่ยืนยันแล้ว

| เรื่อง | ข้อสรุป |
| --- | --- |
| ขอบเขตการลงมือ | ทำทีละ Phase แล้วตรวจรับก่อนไป Phase ถัดไป |
| `openingBalanceDate` (F3) | ตัวเลือก A: คงกติกา "สิ้นวัน" (`date > openingBalanceDate`) แต่ UI ต้องบอกชัดว่า "ยอด ณ สิ้นวันที่ ..." และเตือนเมื่อมีรายการวันเดียวกันที่ยังไม่ถูกนับ |
| Legacy routes (R7) | ย้าย auth redirects ไป `next.config.ts` (คง `?next=`) หากมี bookmark ภายนอกให้คง redirect ไว้แทนการลบ |

## Phase 1 (P0): บั๊กตัวเลขการเงิน, Auth, มือถือ

### 1.1 ตัวเลขการเงิน
- Goals: เช็กทศนิยมด้วย `Math.round(v * 100) / 100 !== v` แทน `Math.round(v * 100) !== v * 100` (ปฏิเสธ 1.15 ทั้งที่ถูกต้อง) ตรวจพบรูปแบบเดียวกันใน `opening-balance-dialog.tsx` และ `transfer-dialog.tsx` ต้องแก้ด้วย
- Safe-to-spend: ติดลบต้องเป็น `at_risk` เสมอ ไม่ให้ `balanceReviewCount > 0` กลบ และไม่เช็ก `safetyBuffer` ซ้ำหลังหักไปแล้ว
- ยอดบัญชี: ตัวเลือก A (ดูตารางด้านบน) พร้อมอัปเดตเทสต์

### 1.2 หมวดหมู่และตัวกรอง
- ฟอร์มแก้ไขใช้ `expenseCategory` / `incomeCategory` เป็นค่าเริ่มต้น และซิงก์ `analysis_category`
- สร้างรายการพร้อมบัญชีแล้วคืน `analysis.accountId` ทันที (ไม่ขึ้น "ยังไม่ระบุบัญชี" จนกว่ารีโหลด)
- ปุ่ม "เลือกที่ยังไม่จัดหมวด" เลือกเฉพาะรายการที่หมวดจริงเป็น "อื่น ๆ"
- จัดหมวดทีละรายการไม่ล้างตัวกรอง, ค้นหาใน `note`, แสดง toast จาก `onSaved`

### 1.3 Statement และรายงาน
- SCB parser: ตัดเวลา `HH:MM(:SS)` ออกจาก description, รองรับบรรทัดต่อ
- Preview ใน finance-settings ส่ง `accountsBalance` เมื่อ `balanceSource === "accounts"`
- รายงานรายบัญชี: ส่ง `transfers` เข้า `cashFlowSeries`, filter bar `flex-wrap`, แก้ข้อความ error "แดชบอร์ด" เป็น "รายงาน"

### 1.4 Auth และมือถือ
- ไม่ตั้งค่า Auth: redirect ไป `/auth/error?reason=unconfigured` แทน 503 plain text และแปลหน้าเป็นไทย
- `PageHeader` บนมือถือไม่บีบ subtitle เป็น 5 บรรทัด
- Avatar บัญชีใช้ไอคอนตามประเภทแทนตัวอักษรแรก (ได้สระ "เ" สำหรับ "เงินสด")
- วันครบกำหนดบัตรใช้ `formatDate`, หน้า `/wallet/[id]` มีปุ่มกลับ

## Phase 2 (P1): ประสิทธิภาพ, ยุบ IA, UX หลัก
- Shared finance store (ลด 4x full scan เหลือ 1x) และ `attachExpenseAnalysis` แบบ `.in("expense_id", ids)`
- Statement import แบบ batch แทน 400 request ต่อ 100 แถว
- ยุบ `/accounts` เข้า `/wallet` (ปุ่มเพิ่มบัญชี, บันทึกเงินโอน, กระทบยอด, สลับมุมมอง) และย้าย `/balance-review` ออกจากตั้งค่า
- รวม Edit + Analysis เป็น Transaction Dialog เดียว, รวม bulk panel เป็นแถบเดียว
- ยกระดับ Demo Mode (ยอดตั้งต้น, ข้อมูลย้อนหลัง, SafeToSpendCard) และลด clutter บนมือถือ

## Phase 3 (P2): ตัวช่วยและเก็บกวาด
- Quick category chips, เตือนรายการซ้ำ, จ่ายบิลจาก Dashboard
- `/statements`, `/bills`, `/budgets`, `/reports` ตามรายละเอียดในแผนเดิม
- ซ่อน path migration และ UUID จาก UI, ลบ legacy routes และ dead code

## การตรวจรับ
`npm run typecheck`, `npm run lint`, `npm test`, `npm run build` ต้องผ่าน 0 error / 0 warning ทุกระยะ พร้อมเทสต์ใหม่ของทุกบั๊กที่แก้ และไล่ทดสอบ Desktop + Mobile ด้วยมือ
