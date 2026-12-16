# แผนการปรับปรุง UI/UX และ Navigation — vaultessed (Option B: Nested Route `/wallet/[id]`)

## เป้าหมาย

เปลี่ยนสถาปัตยกรรมหน้า **บัญชีและบัตร** จากแบบ query param (`/wallet?account=:id`) เป็น **Option B: Nested Route (`/wallet/[id]`)** เพื่อให้แยกหน้า **Master List (`/wallet`, `/accounts`)** กับหน้า **Detail (`/wallet/[id]`)** ชัดเจนตามรูปแบบ Dashboard → List → Detail พร้อมเก็บงาน **UI Polish 4 จุด** ที่ตรวจพบบนเบราว์เซอร์จริงว่ายังไม่เปลี่ยนหรือถูก override

- **ข้อกำหนด Design System**: ใช้ semantic tokens ของ `@pongpakbn/tokens` เสมอ (ไม่ใช้สี hard-coded, ไม่ใช้ emoji, ผ่าน `contrast.test.ts` และ `design-rules.test.ts` ทั้ง Light และ Dark mode ตาม [DESIGN.md](../DESIGN.md))

---

## สถาปัตยกรรม (Option B)

```mermaid
flowchart LR
    Dashboard["/ (ภาพรวมทุกบัญชี)"] --> WalletList["/wallet (List บัตรทั้งหมด)"]
    Dashboard --> AccountsList["/accounts (List บัญชี + เงินโอน)"]
    WalletList -->|"คลิกบัตร (router.push)"| CardDetail["/wallet/[id] (Detail ของบัตรใบเดียว)"]
    AccountsList -->|"คลิกแถวบัญชี (router.push)"| CardDetail
    CardDetail -->|"สลับบัตรในหน้า Detail (router.replace)"| CardDetail
    CardDetail -->|"ปุ่ม Back (PageHeader)"| WalletList
    CardDetail -->|"ดูรายจ่ายทั้งหมด"| Expenses["/expenses?account=:id"]
    CardDetail -->|"ดูรายรับทั้งหมด"| Incomes["/incomes?account=:id"]
    CardDetail -->|"ดูบิลทั้งหมด"| Bills["/bills?account=:id"]
```

### กติกาหลัก
1. **Master List (`/wallet`)**: แสดงรายการบัตรทั้งหมดเป็นกริด (`WalletCard` ของแต่ละบัญชี พร้อมยอดคงเหลือ/ยอดค้าง) คลิกใบไหนก็เข้า `/wallet/[id]` ทันที ไม่ต้องอัดทั้ง list และ detail ไว้ในหน้าเดียว
2. **Card Detail (`/wallet/[id]`)**:
   - ใช้ `PageHeader` พร้อม `back={{ href: "/wallet", label: "บัญชีและบัตร" }}`
   - มี **Local Card Switcher** (`FieldSelect` ในช่อง `action` ของ `PageHeader`) สำหรับสลับดูบัตรใบอื่นด้วย `router.replace("/wallet/" + nextId)` เพื่อไม่ให้กด Back แล้วย้อนทุกใบที่เคยเปิด และไม่พก state ข้ามไปหน้าอื่น
   - แสดงบัตรแบบ interactive (`TiltCard` หน้า-หลัง) + ปุ่ม "ปรับแต่งบัตรใบนี้" + `CardInfoPanel` + `StatGrid` + `CardSections` พร้อมลิงก์ไป `/expenses?account=:id`, `/incomes?account=:id`, `/bills?account=:id`
3. **Validation & Fallback**:
   - หากเข้า `/wallet/invalid-id` (หรือไม่พบบัญชี) → แสดง `EmptyState` ("ไม่พบบัญชีหรือบัตรนี้") พร้อมปุ่มกลับไป `/wallet` ไม่ crash
   - หากมีลิงก์เก่า `/wallet?account=:id` → redirect (`router.replace`) ไป `/wallet/:id` ให้อัตโนมัติ

---

## รายละเอียดการเปลี่ยนแปลง

### Phase 1: Nested Route `/wallet/[id]` (Option B)

#### 1.1 `[NEW]` `src/app/(app)/wallet/[id]/page.tsx`
- สร้าง dynamic route ตาม convention Next.js 16 ที่ `params` เป็น `Promise<{ id: string }>`
- ส่ง `accountId` ไปยัง `WalletDetailContent`

#### 1.2 `[NEW]` `src/components/wallet/wallet-detail-content.tsx`
- แสดงรายละเอียดของบัตรใบเดียวที่ตรงกับ `accountId`:
  - `PageHeader` พร้อม `back={{ href: "/wallet", label: "บัญชีและบัตร" }}`, ชื่อบัตร, และ **Local Card Switcher** (`FieldSelect` สลับไปบัตรอื่นด้วย `router.replace`)
  - การ์ด `TiltCard` (หน้า-หลัง สำหรับบัตรเครดิต/เดบิต) + ปุ่ม `ปรับแต่งบัตรใบนี้` (`CardAppearanceDialog`) ข้าง `CardInfoPanel`
  - `StatGrid` 4 ช่องของบัตรนั้น + `CardSections` พร้อมลิงก์ "ดูรายจ่ายทั้งหมดของบัญชีนี้", "ดูรายรับ", "ดูบิลทั้งหมดของบัญชีนี้"
  - กรณี `accountId` ไม่ตรงกับบัญชีใดๆ → แสดง `EmptyState` พร้อมลิงก์กลับ `/wallet`

#### 1.3 `[MODIFY]` `src/components/wallet/wallet-content.tsx`
- ปรับ `/wallet` ให้เป็นหน้า **Master List** ของบัตรทั้งหมด:
  - แสดงกริดของบัตรทุกใบ (`grid gap-5 sm:grid-cols-2 xl:grid-cols-3`) โดยแต่ละใบเป็น `<Link href={"/wallet/" + encodeURIComponent(a.id)}>` ห่อ `WalletCard`
  - รองรับ redirect ลิงก์เก่า `/wallet?account=:id` → `router.replace("/wallet/" + encodeURIComponent(id))`

#### 1.4 `[MODIFY]` `src/components/accounts/accounts-content.tsx`
- เปลี่ยนลิงก์ใน `AccountRow` จาก `/wallet?account=${id}` เป็น `/wallet/${encodeURIComponent(account.id)}` (คงการแยก `<ActionMenu>` อยู่นอก `<Link>` ไว้เหมือนเดิม)

#### 1.5 `[MODIFY]` `src/lib/navigation.ts`
- ตรวจสอบ `isActivePath` (รองรับ prefix `/wallet/` อยู่แล้ว) และปรับ `addAction` ให้ `/wallet/[id]` ชี้ไป `/accounts?add=1` หรือ quick entry อย่างเหมาะสม

#### 1.6 `[MODIFY]` `docs/multi-account.md`
- อัปเดตหัวข้อ `กระเป๋าบัตร (/wallet) และบัญชีที่เลือก` ให้ตรงกับโครงสร้าง `/wallet` (List) → `/wallet/[id]` (Detail)

---

### Phase 2: เก็บงาน UI Polish 4 จุดที่ยังไม่เปลี่ยนจริงบนเบราว์เซอร์

#### 2.1 Dialog Scrollbar Clipping — `src/components/ui/dialog.tsx` + callers
- ปรับลำดับใน `DialogContent`: `cn("max-h-dialog flex flex-col", className, "overflow-hidden")` เพื่อให้ `overflow-hidden` บน outer `ModalContent` ไม่ถูก `overflow-y-auto` จาก caller ทับ
- ลบ `overflow-y-auto` ที่ซ้ำซ้อนออกจาก `<DialogContent>` ของฟอร์มต่างๆ (`expense-form.tsx`, `quick-entry.tsx`, `bill-form.tsx`, `bill-payment-dialog.tsx`, `bill-history-dialog.tsx`, `card-appearance-dialog.tsx`, `income-form.tsx`, `transaction-detail-dialog.tsx`, `installment-plans-content.tsx`, `transaction-analysis-dialog.tsx`)

#### 2.2 Sidebar Active Surface & Profile DropdownMenu — `src/components/layout/sidebar.tsx`, `src/app/globals.css`
- **Sidebar Active Item**: กำหนดให้ `[data-slot="sidebar-item"][aria-current="page"]` ใช้ `background-color: var(--wds-color-surface-card)` และ `border: 1px solid var(--wds-color-border-subtle)` (เป็นพื้นขาวตัดกับพื้น sidebar สีเทาอ่อนใน Light mode และ elevated card มีขอบชัดใน Dark mode)
- **Profile DropdownMenu**:
  - เปิด `DropdownMenu` ได้ทั้งตอน **login และโหมดตัวอย่าง** (ในโหมดตัวอย่างแสดง Theme switch + ลิงก์ไปตั้งค่า; ตอน login แสดง จัดการโปรไฟล์ + Theme switch + `<DropdownMenuSeparator />` + ออกจากระบบ)
  - ใส่ `className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-48"` บน `<DropdownMenuContent>` ให้ความกว้างพอดีกับปุ่ม profile / active menu
  - แสดง **Theme Switch** (`Switch` + ไอคอน `SunIcon`/`MoonIcon` ที่เปลี่ยนตามธีมที่แสดงอยู่จริง) แทนเมนูข้อความธรรมดา

#### 2.3 Calendar Fixed 6-Week Height — `src/app/globals.css`, `src/components/shared/date-picker.tsx`
- ล็อกความสูงขั้นต่ำของตารางวันในปฏิทิน (`DatePicker` popover grid) ให้เท่ากับ 6 สัปดาห์ (`268px` / เท่ากับเดือน 6 แถว) เพื่อไม่ให้กล่องปฏิทินขยับ 40px เวลาเปลี่ยนระหว่างเดือน 5 สัปดาห์กับ 6 สัปดาห์

---

## แผนการตรวจสอบ (Verification Plan)

### Automated Tests
1. `npm run lint` — ตรวจ ESLint + Stylelint
2. `npm run typecheck` — ตรวจ TypeScript (`tsc --noEmit`)
3. `npm run check:workspace` — ตรวจ `wds-check`
4. `npm test` — รัน Vitest รวมถึง `design-rules.test.ts`, `contrast.test.ts`, `navigation.test.ts`
5. `npm run build` — ตรวจ Next.js production build (รวม dynamic route `/wallet/[id]`)

### Browser Verification (`http://localhost:4000`)
1. **Option B Nested Route**:
   - เข้า `/wallet` → เห็นกริดบัตรทั้งหมด → คลิกบัตร → URL เปลี่ยนเป็น `/wallet/acc-demo-2`
   - กดสลับบัตรในหน้า Detail → URL เปลี่ยนด้วย `router.replace` → กด Back ต้องกลับไป `/wallet` ทันที (ไม่ย้อนทีละใบ)
   - เข้า `/accounts` → คลิกแถวบัญชี → ไป `/wallet/acc-demo-2` → กด Back กลับ `/accounts`
   - เข้า `/wallet/invalid-id` → แสดง `EmptyState` ไม่ crash พร้อมปุ่มกลับ `/wallet`
   - เข้า `/wallet/acc-demo-2` → กด "ดูรายจ่ายทั้งหมดของบัญชีนี้" → ไป `/expenses?account=acc-demo-2` → ออกไป `/` หรือ `/bills` ต้องไม่ติด filter
2. **UI Polish 4 จุด**:
   - **Sidebar Active**: ตรวจทั้ง Light และ Dark mode ว่าเมนูที่เลือกมีพื้นหลัง `surface-card` + ขอบชัดเจน
   - **Profile Dropdown**: กดที่มุมล่างซ้าย (ทั้งโหมดตัวอย่างและ login) → เปิด dropdown ความกว้างพอดี trigger + กด Switch สลับธีม Light/Dark ได้ทันที + มีเส้นคั่นก่อน Logout
   - **Dialog Scrollbar**: เปิด `ExpenseForm` / `QuickEntry` → ขยายรายละเอียด → scrollbar ไม่ชนมุมโค้ง และปุ่ม `×` ตรึงอยู่กับที่
   - **Calendar**: เปิด `DatePicker` แล้วกดเปลี่ยนเดือนระหว่าง 5 สัปดาห์ (`ธ.ค. 2569`) กับ 6 สัปดาห์ (`ส.ค. 2569`) → ความสูงกล่องเท่าเดิม (0px layout shift)
