# แผนการทำ Nested Route `/wallet/[id]` และ 3 Scoped Detail Tabs

## เป้าหมาย

แยกหน้า **บัญชีและบัตร** ออกเป็น **Master List (`/wallet`)** และ **Card Detail (`/wallet/[id]`)** พร้อม **3 แท็บเฉพาะของบัตรใบนั้น (`ภาพรวม` · `รายการ` · `บิลและผ่อน`)** โดยยึดหลัก **Locality of Control**:

- **เมนูด้านนอก (Sidebar)**: คงเป็นภาพรวมทุกบัญชีและศูนย์จัดการเต็มรูปแบบเหมือนเดิม (ไม่เปลี่ยนตามบัตรที่เลือก)
- **แท็บด้านในบัตร (`/wallet/[id]`)**: เป็นมุมมองอ่านเร็วเฉพาะบัตรใบนั้น ช่วยให้ดูยอดค้าง, รอบบิล, รายการเข้า–ออก, และบิลที่ตัดบัตรนี้จบในบริบทเดียวกันโดยไม่ต้องเด้งข้ามหน้าไปมา

---

## สถาปัตยกรรมและโครงสร้างแท็บ

```mermaid
flowchart LR
    subgraph Global["Sidebar หลัก (ภาพรวมทุกบัญชีเสมอ)"]
        Home["/ ภาพรวม"]
        Records["/expenses · /incomes · /statements"]
        Wallet["/wallet บัตรของฉัน (List)"]
        Accounts["/accounts จัดการบัญชีและเงินโอน"]
        Plans["/bills · /budgets · /goals"]
        Reports["/reports รายงาน"]
    end

    Wallet -->|"คลิกบัตร (router.push)"| Detail["/wallet/[id] (Detail ของบัตรใบเดียว)"]
    Accounts -->|"คลิกแถวบัญชี (router.push)"| Detail
    Detail -->|"สลับบัตรในหน้า Detail (router.replace)"| Detail
    Detail --- Tab1["แท็บ 1: ภาพรวม"]
    Detail --- Tab2["แท็บ 2: รายการ"]
    Detail --- Tab3["แท็บ 3: บิลและผ่อน"]
    Tab2 -.->|"จัดการในหน้ารายการเต็ม"| Records
    Tab3 -.->|"ดูบิลทั้งหมดของบัญชีนี้"| Plans
```

### บทบาทของแต่ละแท็บใน `/wallet/[id]`

| แท็บ | แสดงอะไร | ขอบเขต / กติกา |
| --- | --- | --- |
| **`ภาพรวม`** *(default)* | `TiltCard` (หน้า–หลัง) + ปุ่มปรับแต่งบัตร + `CardInfoPanel` + `StatGrid` 4 ช่อง + รอบบิลบัตรเครดิต + สรุปหมวดที่ใช้เยอะเดือนนี้ | แสดงเฉพาะข้อมูลของบัตรใบนี้ |
| **`รายการ`** | ฟีดรายการเข้า–ออกและเงินโอนของบัตรนี้ (แบบเบา อ่านง่าย) พร้อมตัวกรองย่อย `ทั้งหมด \| รายจ่าย \| รายรับ` | **ไม่ยก** bulk edit / export CSV / ฟิลเตอร์ 5 ช่องมาซ้ำ — ใส่ลิงก์ *"จัดการในหน้ารายการเต็ม"* ไป `/expenses?account=:id` และ `/incomes?account=:id` แทน |
| **`บิลและผ่อน`** | บิลประจำและแผนผ่อนที่ผูกกับบัตร/บัญชีนี้ | ใส่ลิงก์ *"ดูบิลทั้งหมดของบัญชีนี้"* ไป `/bills?account=:id` |

> **สิ่งที่ห้ามนำมาใส่ในแท็บของบัตร**: `งบประมาณ`, `เป้าหมายออม`, และ `Safe-to-Spend` เพราะเป็นข้อมูลข้ามบัญชีโดยธรรมชาติ ให้คงไว้ใน Sidebar ด้านนอกเท่านั้น

---

## รายละเอียดการเปลี่ยนแปลง

### 1. `[NEW]` `src/app/(app)/wallet/[id]/page.tsx`
- สร้าง dynamic route ตาม Next.js 16 (`params: Promise<{ id: string }>`)
- ส่ง `accountId` ไปยัง `WalletDetailContent`

### 2. `[NEW]` `src/components/wallet/wallet-detail-content.tsx`
- **Header**:
  - ใช้ `PageHeader` พร้อม `back={{ href: "/wallet", label: "บัญชีและบัตร" }}`
  - ใส่ **Local Card Switcher** (`FieldSelect` ในช่อง `action`) สำหรับสลับบัตรอื่นด้วย `router.replace("/wallet/" + encodeURIComponent(nextId))` เพื่อไม่ให้ประวัติ Back สะสมทุกใบที่เปิด และไม่พก state ข้ามไปหน้าอื่น
- **Tab Bar**:
  - ใช้ `SegmentedControl` (หรือ tab bar ของ design system) สลับ 3 แท็บ: `overview` (`ภาพรวม`) | `transactions` (`รายการ`) | `bills` (`บิลและผ่อน`)
  - เก็บแท็บที่เลือกด้วย local state (หรือ `?tab=` เฉพาะในหน้า `/wallet/[id]` โดยไม่รั่วไปหน้าอื่น) และ reset หรือคงแท็บตามความเหมาะสมเมื่อสลับบัตร
- **Tab Content**:
  - `overview`: แสดง `TiltCard` + `CardAppearanceDialog`, `CardInfoPanel`, `StatGrid` (ยอดคงเหลือ/ยอดค้าง, ต้องจ่ายรอบนี้/รายรับเดือนนี้, รายจ่ายเดือนนี้, เงินโอนเดือนนี้), รอบบิลบัตรเครดิต, หมวดที่ใช้เยอะ
  - `transactions`: แสดงรายการของบัญชีนี้เรียงตามวันที่ล่าสุด มีตัวกรองย่อย `ทั้งหมด | รายจ่าย | รายรับ` แสดง `EmptyState` เมื่อยังไม่มีรายการ และมีลิงก์ไป `/expenses?account=:id` / `/incomes?account=:id`
  - `bills`: แสดงบิลและงวดผ่อนที่ผูกกับบัญชีนี้ แสดง `EmptyState` เมื่อยังไม่มีบิลผูกไว้ และมีลิงก์ไป `/bills?account=:id`
- **Validation**:
  - หาก `accountId` ไม่ตรงกับบัญชีใดๆ (เช่น `/wallet/invalid-id` หรือบัญชีที่ถูกลบ) → แสดง `EmptyState` ("ไม่พบบัญชีหรือบัตรนี้") พร้อมปุ่มกลับไป `/wallet`

### 3. `[MODIFY]` `src/components/wallet/wallet-content.tsx`
- ปรับ `/wallet` เป็นหน้า **Master List** แสดงกริดของบัตรทุกใบ (`grid gap-5 sm:grid-cols-2 xl:grid-cols-3`) โดยแต่ละใบเป็น `<Link href={"/wallet/" + encodeURIComponent(a.id)}>` ห่อ `WalletCard`
- รองรับ redirect ลิงก์เก่า `/wallet?account=:id` → `router.replace("/wallet/" + encodeURIComponent(id))`

### 4. `[MODIFY]` `src/components/accounts/accounts-content.tsx`
- เปลี่ยนลิงก์ใน `AccountRow` จาก `/wallet?account=${id}` เป็น `/wallet/${encodeURIComponent(account.id)}` โดยยังคงแยก `<ActionMenu>` อยู่นอก `<Link>`

### 5. `[MODIFY]` `src/lib/navigation.ts` & `docs/multi-account.md`
- ตรวจ `isActivePath` (รองรับ prefix `/wallet/` อยู่แล้ว) และปรับ `addAction(pathname)` ให้รองรับ `/wallet/[id]`
- อัปเดตหัวข้อกระเป๋าบัตรใน `docs/multi-account.md` ให้ตรงกับโครงสร้าง `/wallet` → `/wallet/[id]` + 3 แท็บ

---

## แผนการตรวจสอบ (Verification Plan)

### Automated Tests
1. `npm run lint` — ตรวจ ESLint + Stylelint
2. `npm run typecheck` — ตรวจ TypeScript (`tsc --noEmit`)
3. `npm run check:workspace` — ตรวจ `wds-check`
4. `npm test` — รัน Vitest รวมถึง `navigation.test.ts`, `design-rules.test.ts`, `contrast.test.ts`
5. `npm run build` — ตรวจ Next.js production build (รวม dynamic route `/wallet/[id]`)

### Manual / Browser Verification
1. เข้า `/wallet` → เห็นกริดบัตรทั้งหมด → คลิกบัตร → เปลี่ยนเป็น `/wallet/acc-demo-2` และ Sidebar ยังคง highlight `บัญชีและบัตร`
2. ทดสอบสลับทั้ง 3 แท็บ (`ภาพรวม`, `รายการ`, `บิลและผ่อน`) และตัวกรอง `ทั้งหมด | รายจ่าย | รายรับ` ในแท็บ `รายการ`
3. กดสลับบัตรจาก Local Card Switcher → URL เปลี่ยนด้วย `router.replace` → กดปุ่ม Back ของเบราว์เซอร์ต้องกลับไป `/wallet` ทันที (ไม่ย้อนทีละบัตร)
4. เข้า `/accounts` → คลิกแถวบัญชี → ไป `/wallet/acc-demo-2` → กด Back กลับ `/accounts` (และกด `<ActionMenu>` ไม่ trigger navigation)
5. เข้า `/wallet/invalid-id` → แสดง `EmptyState` ไม่ crash พร้อมปุ่มกลับ `/wallet`
6. เข้า `/wallet?account=acc-demo-2` → redirect ไป `/wallet/acc-demo-2` อัตโนมัติ
7. กด *"จัดการในหน้ารายการเต็ม"* → ไป `/expenses?account=acc-demo-2` → เมื่อเปลี่ยนไป `/` หรือ `/bills` ต้องไม่ติด filter ข้ามหน้า
8. ตรวจ Empty State ของบัตรที่ยังไม่มีรายการและยังไม่มีบิลผูกไว้ ทั้งบน Desktop และ Mobile
