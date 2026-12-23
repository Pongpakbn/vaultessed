# สิ่งที่ควรย้ายไปทำใน Workspace (`@pongpakbn/*`)

เอกสารนี้รวบรวมของที่ vaultessed ต้อง **เขียนเองหรือ override เอง** เพราะ design system ยังไม่มี
ถ้าให้ Workspace ทำ โปรเจกต์อื่นจะได้หน้าตาและพฤติกรรมเดียวกัน และ vaultessed ลบโค้ดส่วนนี้ทิ้งได้

อ่านคู่กับ [ui-navigation-plan.md](ui-navigation-plan.md) และ [wallet-detail-tabs-plan.md](wallet-detail-tabs-plan.md)
(ตำแหน่งไฟล์ในตารางอ้างอิงจาก repo นี้ ณ commit `3433914` บน `master`)

> **สถานะตรวจกับ `@pongpakbn/*` 0.22.0 (2569-12-16):** ส่วนใหญ่ของหัวข้อ 1-3 ด้านล่าง **DS ปล่อยแล้ว** (เอกสารนี้เขียนจากเวอร์ชันเก่า)
> สรุปการตรวจอยู่ที่ **หัวข้อ 6** ซึ่งตรวจทีละหน้า: อะไรที่ DS มีแล้วแต่ vaultessed ยังเขียนเอง (ต้องย้าย)
> และอะไรที่ DS ยังไม่มีจริง (ต้องขอ) ตารางในหัวข้อ 1-3 เก็บไว้เป็นประวัติ อย่าใช้เป็นสถานะปัจจุบัน

> **ความคืบหน้าการย้าย (2569-12-16):** ฟอร์มใน dialog ทั้งหมดย้ายไปใช้ `Field` / `AmountInput` / `Alert` / `Disclosure` และโครงสร้าง `DialogForm` (header กับ footer ตรึง เลื่อนเฉพาะเนื้อหา) แล้ว ได้แก่ รายจ่าย รายรับ บิล จ่ายบิล งบ เป้าหมาย บัญชี ยอดตั้งต้น โอนเงิน เพิ่มรายการด่วน แผนผ่อน (2 dialog) วิเคราะห์รายการ Statement (บัญชี, PIN) และหน้าตั้งค่าข้อมูลการเงิน
> **`<details>` ทั้งหมดย้ายเป็น `Disclosure` แล้ว** (CSS `summary`/`details` ใน globals.css ลบแล้ว) · `DemoBanner` → `Alert`, profile-settings → `Field`, `Drawer size="lg"` ย้ายแล้ว · ตัวกรองที่ใช้อยู่ใช้ `Tag onRemove` แล้ว, กราฟรายจ่ายรายวันใช้ `Chart` แล้ว · **ที่ยังไม่ได้ย้าย:** `DataTableToolbar` (ขาดพับตัวกรองบนมือถือ, chips, ช่องใส่ตัวเลือกบัญชี) · `dirty`/`onDiscard` · checkbox ในแถวตาราง · `card-appearance-controls` · `BottomNavigation` (ขาดปุ่ม + กลางแถบ) · `Chart` อีก 3 ตัว (กระแสเงินสด, รายรับ-รายจ่ายรายเดือน, สัดส่วนหมวด — ใช้เส้นอ้างอิง/แท่งคู่/โดนัท ที่ `Chart` ยังไม่รองรับ)

> **สถานะล่าสุด (2569-12-17):** `Alert` (17 ไฟล์), `Field` (17), `AmountInput` (12), `Disclosure` (9) ใช้ครบแล้ว และ `<details>` ดิบไม่เหลือ
> ข้อความ error ที่เขียนเองด้วย `role="alert"` เปลี่ยนเป็น `Alert` แล้ว (เหลือเฉพาะ live region ที่ซ่อนไว้ในฟอร์มรายจ่ายและรายรับ ซึ่งตั้งใจ)
> `transaction-drawer.tsx` เป็น drawer ตัวเดียวสำหรับเปิดรายการจากหน้ารายจ่าย รายรับ ปฏิทินและบัตร ใช้ `Drawer size="lg"` แล้ว
> **ย้ายไม่ได้จนกว่า DS เพิ่ม:** `DataTableToolbar` (ขาดพับตัวกรองบนมือถือ + chips, N2) · `Chart` กับกราฟแท่งคู่และโดนัท (N7) · `Checkbox` ที่ซ่อน label (N13)
> · `dirty`/`onDiscard`: DS ถามเฉพาะตอน Esc, คลิกนอก และปุ่มปิดมุม แต่ปุ่ม "ยกเลิก" ในฟอร์มเรียกปิดเองโดยไม่ผ่านตัวถาม จึงยังต้องเก็บ `useConfirmedAction` ไว้ (ดู N26)
> 
> **สถานะ `@pongpakbn/*` 0.23.x (2569-12-17): DS ปล่อยแล้ว N1, N2, N5, N13, N18, N19, N26** (0.23.0 เพิ่มคอมโพเนนต์ 0.23.1-0.23.2 แก้ความกว้างตัวกรอง)
> - ย้ายแล้ว: N13 `Checkbox labelHidden` (ช่องเลือกแถว 4 จุด) · N2 `DataTableToolbar` (รายจ่าย/รายรับ: พับตัวกรองบนมือถือ + `Tag` + ล้างทั้งหมด) · N1 `StatCard`/`StatGrid` และ N5 `PageHeader` (ผ่านตัวห่อบางที่ `shared/stat-card.tsx`, `layout/page-header.tsx` เพราะเพิ่ม `data-hero-card` และ `next/link`) · N19 `ConfirmDialog` (ใต้ `ConfirmActionDialog`/`ConfirmDeleteDialog`)
> - ยังไม่ย้าย: N18 `ModalForm` (ตัวของโปรเจกต์ผูกกับตัวแยก header และสไตล์แถบเลื่อน `.dialog-scroll`; ต้องให้ DS รับ class ของพื้นที่เลื่อนก่อน) · N26 `DialogCancel` (ลิ้นชักรายการมีตัวถามของตัวเองที่คุมทั้งการปิดและการสลับแท็บ DS คุมได้แค่การปิด) · `Chart` N7 ยังรอ
> **ที่ตั้งใจไม่ย้าย:** `type="number"` ที่เหลือ (วันที่ 1-31, จำนวนงวด, เปอร์เซ็นต์) ไม่ใช่เงิน จึงไม่ใช้ `AmountInput` · ช่องกรอก PIN เป็นกล่องทีละหลัก

ลำดับความสำคัญ: **P1** ทำให้ก่อน โปรเจกต์อื่นเจอเรื่องเดียวกันแน่ · **P2** ควรทำ · **P3** ถ้ามีเวลา

---

## 1. คอมโพเนนต์ที่ยังไม่มีใน DS

| # | P | สิ่งที่ต้องมี | ตอนนี้ vaultessed ทำอย่างไร | ข้อเสนอ API |
|---|---|---|---|---|
| 1.1 | P1 | **Breadcrumb** | เขียนเองใน `src/components/layout/top-bar.tsx` (`nav` + `ol`, ชิ้นสุดท้ายเป็น `aria-current="page"`, ชิ้นก่อนหน้าเป็นลิงก์, ตัดคำยาวด้วย truncate) | `<Breadcrumb items={[{label, href?}]} linkAs={...} />` รับ `linkAs` เหมือน Sidebar เพื่อให้ใช้ลิงก์ของ router ได้ |
| 1.2 | P1 | **ช่องใน `SidebarInsetHeader`** สำหรับปุ่มย่อ sidebar + breadcrumb ฝั่งซ้าย และ actions ฝั่งขวา | DS วาดปุ่มเมนู (ไอคอนสามขีด) ให้เองและเรา **ซ่อนด้วย CSS** (`[&>[data-slot=sidebar-trigger]]:hidden` ใน `shell-frame.tsx`) แล้ววางปุ่มของเราเองใน `title` | prop `leading` / `trailing` หรือให้ `SidebarTrigger` รับ `icon`/`iconOpen`/`iconClosed` เปลี่ยนได้ |
| 1.3 | P1 | **ปุ่มย่อ/ขยาย sidebar ที่ไอคอนต่างกันตามสถานะ** | `SidebarToggle` ใน `top-bar.tsx` ใช้ `useSidebarFrame()` + ไอคอน `SidebarPanelIcon` | `SidebarTrigger` ใช้ไอคอน panel-left-close (เปิดอยู่) / panel-left-open (ซ่อนอยู่) เป็นค่าเริ่มต้น |
| 1.4 | P2 | **ThemeToggle** (ไอคอนดวงอาทิตย์/พระจันทร์) | `ThemeToggle` ใน `top-bar.tsx` อ่าน `data-theme` บน `<html>` ด้วย `useSyncExternalStore` + `MutationObserver` เพื่อไม่ให้ SSR พัง (`document is not defined`) และไม่ขัดกับที่อื่นที่สลับธีม | `<ThemeToggle value onChange />` หรือ hook `useResolvedTheme()` ที่ SSR-safe |
| 1.5 | P1 | **หัวคอลัมน์ที่เรียงลำดับได้** | `src/components/shared/column-header.tsx`: `aria-sort`, ยังไม่เรียง = ลูกศรขึ้นลงซ้อนกัน, เรียงแล้ว = ลูกศรขึ้นหรือลง, มีข้อความ `sr-only` | `TableHead` รับ `sortDirection` + `onSort` และจัดการไอคอนกับ `aria-sort` ให้ |
| 1.6 | P2 | **Drawer หลายขนาด** | `Drawer` กว้างตายตัว ต้องใช้ `className="sm:max-w-2xl"` (lint ห้ามค่า arbitrary เช่น `max-w-[..]`) ใน `transaction-drawer.tsx` | `<Drawer size="sm\|md\|lg\|xl">` |
| 1.7 | P2 | **เตือนก่อนทิ้งข้อมูลที่ยังไม่บันทึก** ใน Dialog/Drawer | เขียนเองใน `transaction-drawer.tsx` (`dirtyRef` + `useConfirmedAction` ถามก่อนปิดหรือสลับแท็บ) และในฟอร์ม (`onDirtyChange`) | prop `dirty` + `onDiscard` บน `Dialog`/`Drawer` ที่ถามยืนยันเมื่อปิดด้วย Esc, คลิกนอก, ปุ่มปิด |
| 1.8 | P3 | **Disclosure / Accordion** | ใช้ `<details>` ของ HTML + CSS เอง (`globals.css` ราวบรรทัด 120) | คอมโพเนนต์ `Disclosure` |
| 1.9 | P3 | **แถบเครื่องมือของตาราง** (ค้นหาพร้อมปุ่มล้าง + dropdown กรอง + แบ่งหน้า) | `data-table-card.tsx`, `field-select.tsx`, `table-pagination.tsx`, ช่องค้นหา+ปุ่มล้างใน `wallet-detail-tabs.tsx` | `DataTableToolbar` ให้ทุกตารางหน้าตาเหมือนกันตามกฎ "ทุกตารางต้องมี search/filter/sort" |

## 2. ไอคอนที่ชุดของ DS ไม่มี

ตอนนี้วาดเองใน `src/components/shared/app-icons.tsx` ควรเพิ่มเข้าชุดกลาง

- `ArrowUpIcon`, `ArrowDownIcon` (ตอนนี้หมุนจาก `ArrowRightIcon`)
- `ChevronsUpDownIcon` (ตอนนี้ซ้อน `ChevronUp` กับ `ChevronDown`)
- `PanelLeftCloseIcon`, `PanelLeftOpenIcon` (คัดลอก path จาก Lucide ซึ่งใช้สัญญาอนุญาต ISC; ดูคอมเมนต์ใน `SidebarPanelIcon`)

ข้อตกลง: **ไม่เพิ่ม `lucide-react` ทั้งแพ็กเกจในแต่ละโปรเจกต์** ให้เพิ่มทีละไอคอนเข้าชุด DS เพื่อให้เส้นและขนาดเป็นชุดเดียวกัน

## 3. Token / สไตล์ที่ตอนนี้ override ใน `src/app/globals.css`

ทุกข้อด้านล่างคือการ override ที่โปรเจกต์อื่นจะต้องเขียนซ้ำ ถ้าไม่ย้ายเข้า DS

| P | เรื่อง | ที่ override ตอนนี้ | ข้อเสนอฝั่ง DS |
|---|---|---|---|
| P1 | ความสูงตัวควบคุมบนเมาส์ | `@media (pointer: fine)` ตั้ง `--wds-size-control-md: 2.25rem` (36px) และ `sm: 2rem` (32px); จอสัมผัสคงค่าเดิม | โหมด density ที่ **ขึ้นกับ pointer** (ค่าเริ่มต้นบนเมาส์ 36/32, บนสัมผัส 40/44) หรือ `data-density="pointer"` เพราะ `compact` ของ DS ลด `sm` เหลือ 28px ต่ำกว่าที่ควร |
| P1 | ขอบตัวควบคุมธีมสว่าง | `--wds-color-control-border: #d9d9de`, `--wds-button-secondary-border: #d9d9de` + เงาบางที่ `[data-slot="control"]` และปุ่ม `secondary` | token ขอบแบบ "soft" ที่เลือกได้ **ต้องตัดสินใจเรื่อง accessibility**: ขอบอ่อนนี้ประมาณ 1.5:1 ต่ำกว่า WCAG 1.4.11 (3:1) ตอนนี้โปรเจกต์ยอมรับเพื่อให้ตรงดีไซน์ ถ้า DS รับไปควรมีทั้ง `strong` (3:1) และ `soft` ให้เลือก |
| P1 | Focus ring ของ Tabs แบบ underline | `[data-slot="tabs-trigger"]:focus-visible { outline-offset }` และซ่อน ring ตอนคลิกเมาส์ | ตั้ง offset และใช้ `:focus-visible` เป็นค่าเริ่มต้นของ Tabs |
| P2 | `SegmentedControl` ใหญ่เกิน | adapter `src/components/shared/segmented-control.tsx` ส่ง `size="sm"` ทุกครั้ง (แถบ 40px แทน 48px) | ปรับขนาดเริ่มต้นให้สอดคล้องกับ density ข้างบน |
| P2 | Sidebar: ตัวที่เลือกอยู่ | `[data-slot="sidebar"] [aria-current="page"]` ให้เห็นต่างจากตัวอื่นชัดขึ้น | พื้นหลังของตัวที่เลือกเป็นค่าเริ่มต้น (DS แค่เพิ่มความสว่างของตัวหนังสือ แทบแยกไม่ออก) |
| P2 | Sidebar: ระยะระหว่างบล็อก | `[data-slot="sidebar"] nav { --wds-space-stack-md: 0.75rem }` (จาก 16px เมื่อไม่มีป้ายกลุ่ม) | token แยกสำหรับช่องว่างระหว่างกลุ่มเมนู |
| P2 | `SidebarInsetHeader` เส้นใต้บนมือถือ | `[data-slot="sidebar-inset-header"]` ซ่อนเส้น | prop `divider` เปิด/ปิดได้ |
| P3 | Dialog: scrollbar | บล็อก `.dialog-scroll` ใน `globals.css` (DS 0.22.0 มี `ModalBody` และ scrollbar บางให้แล้ว ที่ขาดคือสี thumb ในธีมมืดกับตำแหน่งชิดขอบ) | ดู [ds-request-dialog-scroll.md](ds-request-dialog-scroll.md) |
| P2 | Select ที่ถูกปิดใช้งาน | `button[data-slot="control"][data-disabled]` ให้สีเหมือนช่องกรอก | แก้สีในคอมโพเนนต์ |
| P3 | รายการของ Select ในธีมมืด | `[data-theme="dark"] [data-slot="select-content"]` พื้นกับขอบเกือบสีเดียวกับหน้า | ปรับ token surface/border |
| P3 | Calendar | `[data-slot="calendar"] tbody` ให้สูงเท่ากัน 6 แถว ไม่ให้ popover ขยับตามเดือน | แสดง 6 แถวเสมอเป็นตัวเลือก |
| P3 | การ์ด hero ในธีมมืด | `[data-theme="dark"] [data-hero-card]` ไม่ให้พื้นเป็นสีขาวทั้งผืน | ปรับ token `surface-inverse` ในธีมมืด |
| P3 | ปุ่มเล็กบนจอสัมผัส | `@media (pointer: coarse) { [data-slot="button"] { min-height: 2.5rem } }` | รวมกับ density ข้างบน |

**ไม่ต้องย้าย** (เป็นเรื่องเฉพาะแอปนี้): สไตล์บัตร `wallet-*`, `.scrollbar-hidden`, scrim บนหน้าบัตร, container query ของ donut

## 4. กติกาที่ควรเขียนลงเอกสารของ DS

1. **Breadcrumb**
   - ประกอบจาก **หน้าจริงเท่านั้น** (หน้าหลักใน sidebar แล้วตามด้วยหน้าย่อย) ห้ามใช้ป้ายกลุ่มเมนู และห้ามขึ้นต้นด้วยหน้าแรกของแอปเสมอ
   - แสดงเมื่อมีตั้งแต่ **2 ชั้นขึ้นไป** หน้าชั้นเดียวไม่แสดง (ซ้ำกับหัวหน้าและ sidebar)
   - ชิ้นสุดท้ายคือหน้าปัจจุบัน ไม่เป็นลิงก์; หน้าที่ไม่รู้จักให้ถอยไปแสดงหน้าแม่ที่ใกล้ที่สุด
   - ตัวอย่างตรรกะอยู่ที่ `src/lib/breadcrumbs.ts` พร้อมเทสต์ `breadcrumbs.test.ts`
2. **Sidebar:** ทุกกลุ่มมีป้ายหมด หรือไม่มีป้ายเลย ห้ามมีป้ายแค่บางกลุ่ม (ตอนนี้เลือกแบบไม่มีป้าย แยกบล็อกด้วยช่องว่าง 12px)
3. **ไอคอน:** ใช้จากชุดกลางเท่านั้น ถ้าไม่มีให้เพิ่มเข้าชุดก่อน (ข้อ 2)
4. **ตาราง:** ค้นหา + กรองรายคอลัมน์ + เรียง ครบทุกตาราง (กฎส่วนตัวของทีม ดู `~/.claude/CLAUDE.md`)

## 5. ลำดับที่แนะนำ

1. ไอคอน (ข้อ 2) และ Breadcrumb (1.1) เป็นของใหม่ ไม่กระทบโปรเจกต์ที่ใช้อยู่
2. ช่องใน `SidebarInsetHeader` + ปุ่มย่อ sidebar (1.2, 1.3) แล้วค่อยย้าย top bar เป็นแพตเทิร์นกลาง
3. density ตาม pointer + ขอบ soft (หัวข้อ 3 แถว P1) **ต้องตัดสินใจเรื่อง accessibility ก่อน** เพราะกระทบทุกโปรเจกต์
4. ที่เหลือทยอยทำตาม P2/P3

เมื่อ DS ปล่อยแต่ละข้อ ให้ vaultessed ลบโค้ดที่เกี่ยวข้อง (ไฟล์และบรรทัดใน `globals.css` ที่อ้างไว้ข้างบน) ในรอบเดียวกับที่อัปเดตเวอร์ชันแพ็กเกจ

---

## 6. ผลตรวจทีละหน้า (DS 0.22.0, ตรวจเมื่อ 2569-12-16)

วิธีตรวจ: เทียบรายการ export ของ `@pongpakbn/ui` / `icons` กับโค้ดใน `src/` (ค้น pattern ที่เขียนเอง เช่น `<details>`,
`type="number"`, `role="alert"`, ปุ่มกรองที่ทำเอง) แล้วอ่านไฟล์ที่เกี่ยวข้อง **ตรวจจากโค้ด ยังไม่ได้เปิดดูทุกหน้าในเบราว์เซอร์**
ตัวเลข "N ไฟล์" นับจากการค้นข้อความ อาจคลาดเคลื่อนเล็กน้อย

### 6.1 สถานะของหัวข้อ 1-3 เดิม

| ข้อ | เรื่อง | DS ปล่อยแล้ว? | vaultessed ย้ายมาใช้แล้ว? |
|---|---|---|---|
| 1.1 | `Breadcrumb` | ใช่ | ใช้แล้ว (`top-bar.tsx`) |
| 1.2 | ช่อง `leading`/`trailing` ของ `SidebarInsetHeader` | ใช่ | ใช้แล้ว (`shell-frame.tsx`) ไม่เหลือ CSS ซ่อนปุ่มเดิม |
| 1.3 | `SidebarTrigger` ไอคอนตามสถานะ + ไอคอน `PanelLeftClose/Open` | ใช่ (ไอคอนอยู่ในชุดแล้ว) | ใช้ `SidebarTrigger` แล้ว |
| 1.4 | `ThemeToggle` + `useResolvedTheme` | ใช่ | ใช้แล้ว |
| 1.5 | `TableHead` รับ `sortDirection`/`onSort` | ใช่ | ใช้แล้ว (`column-header.tsx` เหลือเป็น wrapper บางๆ) |
| 1.6 | `Drawer size="sm\|md\|lg"` | ใช่ | **ยังไม่ย้าย** `transaction-drawer.tsx` ยังใช้ `className="sm:max-w-2xl"` ควรเป็น `size="lg"` (768px) หรือ `md` (560px) |
| 1.7 | `dirty` / `onDiscard` บน `ModalContent`/`DrawerContent` | ใช่ | **ยังไม่ย้าย** ถามก่อนทิ้งข้อมูลด้วย `useConfirmedAction` เองใน 6 ไฟล์ (`expense-form`, `income-form`, `bill-form`, `budget-form`, `goal-form`, `card-transaction-manager`) ส่วนที่เหลือที่ใช้ hook นี้เป็นการยืนยันการลบ/นำไปใช้ ไม่เกี่ยวกับข้อนี้ |
| 1.8 | `Disclosure` | ใช่ | **ยังไม่ย้าย** ใช้ `<details>` + CSS เองใน 11 ไฟล์ และบล็อก `summary` ใน `globals.css` (ราวบรรทัด 117-147) |
| 1.9 | `DataTableToolbar` | ใช่ | **ยังไม่ย้าย** (ดูหน้า รายจ่าย/รายรับ) |
| ข้อ 2 | ไอคอน `ArrowUp/Down`, `ChevronsUpDown`, `PanelLeftClose/Open` | ใช่ | `app-icons.tsx` เหลือแค่ 4 ตัวที่ DS ยังไม่มี (ดู 6.4) |
| ข้อ 3 | density ตาม pointer, ขอบ soft (`data-control-border="soft"`), `--wds-nav-sidebar-group-gap` | ใช่ | ใช้แล้ว ไม่เหลือ override เรื่อง density ใน `globals.css` |

### 6.2 ตรวจทีละหน้า

คำอธิบาย: **ย้าย** = DS มีให้แล้ว vaultessed ควรเลิกเขียนเอง · **ขอ** = DS ยังไม่มี ต้องขอเพิ่ม (เลขข้อใน 6.4)

| หน้า | ใช้ DS แล้ว | ย้าย (DS มีแล้ว) | ขอเพิ่ม |
|---|---|---|---|
| **Shell** (sidebar, top bar, เมนูมือถือ) | `Sidebar*`, `Breadcrumb`, `ThemeToggle`, `SidebarTrigger`, `SegmentedNav`, `DropdownMenu` | `mobile-navigation.tsx` เขียนแถบล่างเองทั้งก้อน ควรใช้ `BottomNavigation` สำหรับ 4 แท็บ (ปุ่ม "+" กลางยังทำไม่ได้ ดู N4) · แบนเนอร์ตัวอย่างข้อมูล `DemoBanner` (div `role="status"`) → `Alert tone="warning"` | N4 (ปุ่มกลางใน BottomNavigation), N5 (PageHeader) |
| **ภาพรวม** `/` | `SectionCard`, `SignedAmount`, `UsageMeter`, `Popover`, `SegmentedControl` (ผ่าน adapter) | `<details>` ใน `safe-to-spend-card` และ `dashboard-load-error` → `Disclosure` · `quick-entry` มี `animate-spin` เอง → `Spinner`, ช่องจำนวนเงิน → `AmountInput`, ข้อความ error → `Field error` · ข้อความ `role="alert"` ล้วนๆ → `Alert` | N1 (StatCard), N6 (sliding pill) |
| **รายจ่าย / รายรับ** | `Pagination`, `Table*` (ผ่าน adapter), `SignedAmount`, `EmptyState` (ผ่าน adapter), `Drawer` (ใน `card-transaction-manager`) | `expense-filters` / `income-filters` ทำแถบกรอง + ปุ่มเปิด/ปิด (`aria-expanded`) เอง → `DataTableToolbar` · `active-filter-chips` ทำปุ่มกลมเอง → `Tag onRemove` · `expense-table` / `income-table` ใช้ `<input type="checkbox">` ดิบ (2 ไฟล์) → `Checkbox` · ฟอร์ม: `<details>`, `type="number"`, Label + `<p>` error เอง → `Disclosure`, `AmountInput`, `Field` | N2 (ตัวกรองบนมือถือ + chips ใน Toolbar), N3 (TimeField) |
| **นำเข้า Statement** | `FileDropzone`, `Checkbox` | `<details>` 2 จุด → `Disclosure` · `role="alert"` หลายจุด → `Alert` · `statement-pin-dialog` มี `<input>` ดิบ → `Input` | — |
| **บัญชีและบัตร** `/wallet`, `/wallet/[id]` | `Tabs`, `Drawer` | `wallet-detail-tabs` ทำช่องค้นหา + ปุ่มล้างเอง → `DataTableToolbar` · `wallet-detail-content` ใช้ recharts เอง (ดู "รายงาน") | ภาพบัตร (`wallet-card`, `card-stack`, `tilt-card`) เป็นของเฉพาะแอป ไม่ต้องขอ |
| **บัญชี** `/accounts` | `SectionCard`, `ActionMenu`, `SignedAmount` | `<details>` 2 จุด → `Disclosure` · dialog: `account-dialog` (2 ช่องตัวเลข), `opening-balance-dialog`, `transfer-dialog` → `AmountInput` + `Field` · `role="alert"` → `Alert` | — |
| **ตรวจรายการโอน** `/accounts/transfers-review` | — | `role="alert"` 2 จุด, `role="status"` → `Alert` / `LoadingState` | — |
| **บิล** `/bills` | `ActionMenu`, `Checkbox` | `bill-form` มี Label 10 ตัว + ข้อความ error 12 จุด → `Field` · `installment-plans-content` ใช้ `<input type="radio">` และ `type="checkbox"` ดิบ → `RadioGroup`, `Checkbox` และช่องตัวเลข 5 ช่อง → `AmountInput` · `bill-payment-dialog` → `AmountInput` + `Field` | — |
| **งบประมาณ** `/budgets` | `UsageMeter`, `ActionMenu` | `budget-form` → `AmountInput` + `Field` | — |
| **เป้าหมายออม** `/goals` | `UsageMeter`, `ActionMenu` | `goal-form` (2 ช่องตัวเลข), `goals-content` → `AmountInput` + `Field` · `role="alert"` → `Alert` | — |
| **รายงาน** `/reports` | `Select` (ผ่าน adapter), `SectionCard` | กราฟ 4 ตัวเขียนด้วย recharts เอง `Chart` ของ DS รองรับ line/bar/area และมีปุ่ม "ดูเป็นตาราง" ในตัว (กราฟ `CashFlowChart`, `MonthlyIncomeExpenseChart`, `DailyExpenseTrendChart` **น่าจะ** ย้ายได้ แต่ผมยังไม่ได้อ่านโค้ดกราฟแต่ละตัวเทียบกับ `Chart`) ตัวที่มี `<table>` ซ่อนไว้เอง (`CashFlowChart`, `MonthlyIncomeExpenseChart`) จะลบส่วนนั้นได้ | N7 (กราฟโดนัท `ExpenseByCategoryChart` + กราฟที่ต้องใส่เส้นอ้างอิง) |
| **ตั้งค่า** `/settings/*` | `SectionCard`, `Switch` และ `Textarea` (ผ่าน adapter), `ErrorState` | `finance-settings-content` มี Label 8 ตัว + error 13 จุด + ช่องตัวเลข 5 ช่อง → `Field` + `AmountInput` · `card-appearance-controls` มีปุ่มดิบ 3 ปุ่ม (ตัวเลือกสีบัตร) → `RadioGroup` หรือ `SegmentedControl` | N8 (แถบเมนูย่อยของหน้าตั้งค่า) |
| **ยอดเงินจริง** `/balance-review` | — | `balance-source-section`, `balance-review-content` มี `role="alert"` → `Alert` | — |
| **เพิ่มเติม** `/more` | — | — | N5 (PageHeader) |
| **`/pending`, `/plans`, `/settings/integrations`, `/settings/notifications`, หน้า auth** | — | ไม่มีโค้ดในหน้า (redirect หรือยังว่าง) หน้า auth อยู่ใน `@pongpakbn/auth` | — |

**สิ่งที่ DS มีแต่ vaultessed ยังไม่ได้ใช้เลยในหน้าใด:** `AmountInput`, `Field`, `Alert`, `Tag`, `Disclosure`, `DataTableToolbar`,
`DataTable`, `Combobox`, `Spinner`, `RadioGroup`, `Stepper`, `Tooltip` (ตรงๆ), `BottomNavigation`, `Stack`/`Inline`/`Grid`/`Container`,
`StatusPanel`, `CommandPalette`, `DateRangePicker`, `Slider`, `Kbd`, `List`

### 6.3 ผลกระทบถ้าย้ายตามตาราง (เรียงตามคุ้ม)

1. **`Field` + `AmountInput`** (ฟอร์มทุกตัว ~14 ไฟล์): ตอนนี้ทุกฟอร์มเขียน Label, ข้อความ error, `aria-describedby`, `aria-invalid` ซ้ำกันเอง
   ย้ายแล้วลดโค้ดมากที่สุด และได้ตัวหนังสือ "(จำเป็น)" และการจัดรูปแบบเงินที่สม่ำเสมอ ต้องระวัง: `AmountInput` รับ/ส่งค่าเป็น `string` (`onValueChange({ value, formatted })`)
   ไม่ใช่ `onChange` ของ event ตรวจ validation ต่อ (`MAX_TRANSACTION_AMOUNT`, ทศนิยม 2 ตำแหน่ง) ให้ทำงานเหมือนเดิม
2. **`Disclosure`** (11 ไฟล์) แล้วลบบล็อก `summary` ใน `globals.css`
3. **`Alert`** แทนข้อความ `role="alert"` / `role="status"` ที่ตกแต่งเองราว 25 ไฟล์ (ส่วนใหญ่เป็นข้อความ error สั้นๆ ใต้ฟอร์ม ซึ่ง `Field error` จัดการให้ ไม่ต้องใช้ `Alert` ทั้งหมด) รวม `DemoBanner`
4. **`DataTableToolbar` + `Tag`** สำหรับรายจ่าย/รายรับ (หลังได้ N2)
5. **`dirty` / `onDiscard`**, **`Drawer size`**, **Checkbox/RadioGroup ดิบ**, **`Spinner`** เป็นงานเล็ก
6. **`Chart`** สำหรับกราฟที่รองรับ ลองกราฟเดียวก่อนเทียบหน้าตา

### 6.4 ที่ DS ยังไม่มี (คำขอใหม่)

| # | P | สิ่งที่ต้องมี | ตอนนี้ vaultessed ทำอย่างไร | ข้อเสนอ |
|---|---|---|---|---|
| N1 | P2 | **`StatCard`** การ์ดตัวเลขสรุป (ไอคอน + ป้าย + ค่า + หมายเหตุ + โทน inverse) | `src/components/shared/stat-card.tsx` ใช้ในภาพรวม, บิล, รายงาน และ `[data-hero-card]` ใน `globals.css` | `<StatCard label value hint icon tone="default\|inverse" loading />` |
| N2 | P2 | **`DataTableToolbar` รองรับมือถือและ chips ตัวกรองที่ใช้อยู่** | แถบกรองพับเป็น drawer บนมือถือ + `ActiveFilterChips` + ปุ่ม "ล้างทั้งหมด" เขียนเองใน `expense-filters`, `income-filters`, `active-filter-chips` | prop `activeFilters` (แสดงเป็น `Tag onRemove`) + พับเป็น drawer ต่ำกว่าจุดตัดที่กำหนด + `onReset` |
| N3 | P2 | **`TimeField`** (24 ชม. `HH:mm[:ss]`) | `src/components/shared/time-field.tsx` + `src/lib/time-input.ts` | `<TimeField value onChange />` เหมือน `DatePicker` |
| N4 | P2 | **`BottomNavigation` ที่มีปุ่ม action กลาง** | `mobile-navigation.tsx` ใส่ปุ่ม "+" วงกลมยื่นขึ้นตรงกลาง ระหว่างแท็บ 2 + 2 | prop `action={{ label, href, icon }}` หรือ slot ตรงกลาง |
| N5 | P2 | **`PageHeader`** (ชื่อ, คำอธิบาย, action ขวา, สวิตช์หมวดย่อยใต้ชื่อ, ลิงก์ย้อนกลับ) | `layout/page-header.tsx` ใช้ทุกหน้า | `<PageHeader title description action tabs back />` |
| N6 | P3 | **`SegmentedControl` / `SegmentedNav` แบบพื้นเลื่อนตามตัวที่เลือก (sliding pill)** | `shared/sliding-pill.tsx` + selector CSS ยาวๆ ทับ `data-state="on"` (ละเมิดกฎ "ไม่ restyle DS ด้วย className" ทางอ้อม) | `variant="sliding"` |
| N7 | P2 | **`Chart` แบบโดนัท/พาย + เส้นอ้างอิง/stacked** | `ExpenseByCategoryChart` (โดนัท) ยังต้องใช้ recharts เอง พร้อม `<table>` ซ่อนสำหรับ screen reader | `type="donut"` และ prop `referenceLines`, `stacked` |
| N8 | P3 | **เมนูย่อยแบบ sticky ของหน้าตั้งค่า** (แนวตั้งบนจอใหญ่, แถบเลื่อนข้างบนมือถือ) | `settings/settings-frame.tsx` + `.scrollbar-hidden` ใน `globals.css` | `SectionNav` หรือ `Navigation` แบบ `orientation` ตามจอ |
| N9 | P3 | **ไอคอนที่ยังขาด** | `app-icons.tsx` หมุน `ArrowRight` ทำ `ArrowUpRight`, `ArrowDownLeft`, `TrendingUp`, `TrendingDown` (ใช้ใน 7 ไฟล์) | เพิ่ม 4 ไอคอนนี้เข้าชุด |
| N10 | P3 | **Scrollbar ของ dialog** | ดู [ds-request-dialog-scroll.md](ds-request-dialog-scroll.md) | — |
| N11 | P3 | **ตัวเลือก `Select`/`Combobox` ที่ค้นหาได้พร้อมกลุ่ม และใช้ API แบบ `options`** | `ui/select.tsx` (172 บรรทัด) แปลง API แบบ compound เป็นของ DS, `shared/field-select.tsx` เก็บค่าว่างด้วย `"__empty__"` | ให้ `Select` รองรับค่าว่างที่เลือกได้ (`emptyLabel`) แล้วย้ายไปใช้ `options` โดยตรง จะลบ adapter ได้ |

| N12 | P2 | **`Disclosure` ลบเส้นล่างไม่ได้และใส่กรอบเองไม่ได้** | `Disclosure` มี `border-b` ในตัว ห่อด้วยกล่องมีกรอบแล้วเส้นซ้อน; `border-b-0`, `text-xs` โดน lint `wds/no-visual-override` ปฏิเสธ จึงต้องรื้อกรอบที่ห่อทิ้งใน `statement-import`, `bulk-account-panel`, `bulk-category-panel`, `safe-to-spend-card` | variant `bare` (ไม่มีเส้น) และ/หรือ variant `outlined` (มีกรอบของตัวเอง) + prop ขนาดตัวอักษรของเนื้อหา (`size="sm"`) |
| N13 | P2 | **`Checkbox` แบบซ่อน label** | checkbox เลือกแถวใน `expense-table.tsx` และ `income-table.tsx` ยังเป็น `<input type="checkbox">` ดิบ เพราะ `Checkbox` บังคับ `label` ที่มองเห็น | `labelHidden` (ยังอ่านชื่อให้ screen reader) เหมือน `RadioGroup legendHidden` |
| N14 | P3 | **ตัวเลือกแบบการ์ดที่ใส่ preview ได้** | `card-appearance-controls.tsx` ทำปุ่มเลือกตัวละคร/สี/ลวดลายบัตรเอง (รูป + ชื่อ + เครื่องหมายถูก) เพราะ `RadioGroup variant="card"` รับแค่ข้อความ | `Radio` รับ `media` (ReactNode) หรือ component `ChoiceTile` ใน `RadioGroup` |
| N15 | P3 | **`Chart` แยกตัวจัดรูปแบบแกนกับ tooltip** | `formatValue` ใช้ตัวเดียวทั้งแกน, tooltip, ตาราง; ทศนิยมสองตำแหน่งทำให้ป้ายแกน Y ถูกตัด จึงต้องปัดเป็นบาทเต็ม (`DailyExpenseTrendChart.tsx`) ทำให้ tooltip/ตารางเสียความละเอียด | เพิ่ม `formatAxis` แยกจาก `formatValue` และ `formatLabel` ให้ tooltip แสดงวันที่เต็ม (ตอนนี้ได้แค่ค่า `xKey`) |
| N16 | P3 | **`Tag onRemove` ใส่คำว่า "ลบ" นำหน้าให้เอง** | `ActiveFilterChips` เคยส่ง `removeLabel="ลบตัวกรอง …"` ได้ผลเป็น "ลบ ลบตัวกรอง …" ต้องถอด `removeLabel` และแก้ test | ระบุใน doc ของ `Tag` ว่า `removeLabel` ถูกต่อท้ายคำว่า "ลบ" หรือให้ `removeLabel` แทนที่ทั้งข้อความ |
| N17 | P3 | **`Drawer` เรียก callback ตอนเปลี่ยนเนื้อหาข้างใน** | `dirty`/`onDiscard` ของ `DrawerContent` คุมเฉพาะการปิด แต่ `transaction-drawer.tsx` ต้องเตือนตอนสลับแท็บ (รายละเอียด/แก้ไข/จัดหมวด) ด้วย จึงเก็บ guard เดิมด้วย `useConfirmedAction` + ref ไว้ | export hook เช่น `useDiscardGuard({ dirty, onDiscard })` ที่ครอบทั้งการปิดและการสลับแท็บ หรือให้ `Tabs` รับ `onBeforeChange` |

| N18 | P1 | **`ModalForm`** (form ที่ header/footer ตรึง เลื่อนเฉพาะฟิลด์) | `DialogContent` + `DialogForm` ใน `src/components/ui/dialog.tsx`: แยก header ด้วย `child.type === DialogHeader`, ห่อ `ModalBody` เอง, ใส่ `<form><fieldset className="contents">` เพื่อให้ `disabled` ส่งถึงทุกช่อง และให้ footer อยู่นอกพื้นที่เลื่อนแต่ยังอยู่ในฟอร์ม; ฟอร์มใน dialog ~16 ไฟล์พึ่งตัวนี้ | `<ModalForm onSubmit disabled footer={…}>` ใน `Modal`/`Drawer` จัดวางเป็น header → พื้นที่เลื่อน → footer ให้เอง, รับ `disabled` ส่งต่อทุกช่อง, `noValidate` เป็นค่าเริ่มต้น, ไม่ต้องแยก header ด้วย type |
| N19 | P2 | **`ConfirmDialog`** (ยืนยัน/ยืนยันการลบ, async มี busy, ปิดหลังสำเร็จ) | `confirm-action-dialog.tsx`, `confirm-delete-dialog.tsx`, `ui/alert-dialog.tsx`, `hooks/use-confirmed-action.tsx` | `<ConfirmDialog tone="danger" title description confirmLabel onConfirm={async}>` + hook `useConfirm()`; ใช้ `dismissible={false}` ของ `Modal` ที่มีอยู่ |
| N20 | P3 | **การ์ดตารางมาตรฐาน** (หัวการ์ด ไอคอน + ชื่อ + สรุป, เนื้อหา, pager) | `shared/data-table-card.tsx` + `table-pagination.tsx` ห่อ `Pagination` ของ DS | ตรวจก่อนว่า `SectionCard` + `Pagination` รองรับ `icon`, `summary` ในบรรทัดเดียวกับชื่อ และ pager แบบมีเลือกจำนวนแถว; ถ้าไม่ครบให้เพิ่มเป็น prop แทนการห่อเอง |
| N21 | P1 | **พื้นผิว inverse ที่คอมโพเนนต์ข้างในใช้สีถูก** (เช่น `Disclosure`, `Tag`, `Alert` วางในการ์ดพื้นเข้ม) | การ์ด hero ใช้ `bg-surface-inverse` (เข้มในธีมสว่าง) แต่ `Disclosure` ข้างในใช้ token `text-primary`/`text-secondary` ปกติ ได้ตัวอักษรเทาเข้มบนพื้นเข้ม มองไม่เห็นในธีมสว่าง (วัดได้ `rgb(82,82,91)` บน `rgb(24,24,27)`) ตอนนี้แก้ที่ `globals.css` โดยตั้ง `--wds-color-text-primary/secondary` ใน `[data-hero-card]` ให้ชี้ `text-inverse` | ให้ DS มี scope แบบ `<InverseSurface>` หรือ `data-surface="inverse"` ที่ remap token ข้อความ/เส้นขอบทั้งชุดให้เอง ไม่ต้องให้แต่ละแอปไล่แก้ทีละคอมโพเนนต์ |
| N22 | P2 | **`ModalBody` เผื่อที่ให้ focus ring ให้พอ** | DS เว้นซ้าย 4px และบน/ล่าง 0 แต่ ring ยื่นออก 4px (outline 2px + offset 2px) และพื้นที่เลื่อนตัดส่วนที่ล้น ring จึงขาดที่ขอบซ้ายและที่ช่องแรก/ช่องสุดท้าย ตอนนี้ `.dialog-scroll` เพิ่มซ้าย 8px และบน/ล่าง 4px (ชดเชยด้วย margin ลบ) | เผื่อซ้าย/ขวา/บน/ล่างอย่างน้อย 6px ใน `ModalBody` หรือใช้ `outline-offset` ติดลบเมื่ออยู่ใน scroll area |
| N23 | P3 | **พื้นที่จับ scrollbar ของ dialog** | แถบ 4px จับด้วยเมาส์ยาก ตอนนี้ใช้ `::-webkit-scrollbar { width: 10px }` + thumb มี `border-left: 6px solid transparent` + `background-clip: padding-box` ให้เห็นแค่ 4px แต่จับได้ 10px (ต่อจาก N10) | ทำในสไตล์ scrollbar ของ DS เลย |
| N24 | P3 | **`Alert` รองรับ `description`** | `Alert` มีแค่ `title` (และ `action`) ข้อความอธิบายยาวต้องยัดใน `title` เช่น แถบเตือนรายการซ้ำในฟอร์มรายจ่าย | prop `description` แยกบรรทัด น้ำหนักตัวอักษรเบากว่า title |
| N25 | P3 | **`InfoTip`** (ปุ่มไอคอน i ที่แตะได้ทั้งมือถือและเมาส์ เปิดข้อความสั้น) | `Tooltip` ของ DS เปิดด้วย hover/focus เท่านั้น มือถือแตะไม่ได้ จึงยังไม่ใช้กับข้อความอธิบายการทำงาน | `InfoTip` ที่ห่อ `Popover` (แตะ) + `Tooltip` (hover) พร้อม `aria-label` ในตัว |

| N26 | P2 | **ขอปิดผ่านตัวถาม "ทิ้งข้อมูล?" จากปุ่มของเราเอง** | ปุ่ม "ยกเลิก" ในฟอร์ม (`goal-form`, `budget-form`, `bill-form`, `expense-form`, `income-form`) เรียกปิดเอง ตัวถามของ DS (`dirty`) ไม่ทำงานกับปุ่มนี้ จึงเขียน `useConfirmedAction` ซ้ำ | export `useDiscardGuard` หรือ `ModalCancel` ที่เรียกตัวถามเดียวกับปุ่มปิดมุม |

N11 ตรวจแค่ผิวเผิน ควรเทียบกับ `Select` ของ DS (รองรับ `options`, `native`, `invalid`) ก่อนส่งเป็นคำขอ

### 6.5 ลำดับที่แนะนำ

1. ย้าย (ไม่ต้องรอ DS): `Field` + `AmountInput` → `Disclosure` → `Alert` → ของเล็กอื่นใน 6.3 ข้อ 5
2. ส่งคำขอ N1-N5 ให้ DS (กระทบหลายหน้า)
3. **N18 (ModalForm) เป็น P1**: ทุกโปรเจกต์ที่มีฟอร์มใน dialog ต้องเขียนเอง และของเราพึ่งโครงสร้างภายในของ `ModalContent` · N6-N11 ทำเมื่อมีเวลา · N12-N13 (Disclosure, Checkbox) กระทบทุกโปรเจกต์ ควรส่งพร้อม N1-N5; N14-N17 เป็นเรื่องเล็ก

เมื่อย้ายแต่ละข้อ ให้ลบไฟล์/โค้ดที่เกี่ยวข้องในรอบเดียวกัน และอัปเดตตาราง 6.1-6.2

### 6.6 เมื่อ DS ปล่อยแต่ละข้อ vaultessed จะลบ/ย้ายอะไร

ใช้ให้ทีม DS ประเมินผลกระทบ และใช้เป็นเช็กลิสต์ตอน bump เวอร์ชัน (ลบโค้ดเราในรอบเดียวกับที่ย้าย ไม่ให้เหลือสองชุด)

| คำขอ | vaultessed ลบ/แก้ |
|---|---|
| N1 `StatCard` | ลบ `shared/stat-card.tsx` ย้ายทุกจุดที่ใช้ |
| N2 `DataTableToolbar` มือถือ + chips | ลบ `shared/active-filter-chips.tsx` (+test), `expenses/expense-filters.tsx`, `incomes/income-filters.tsx`, `shared/account-filter.tsx` ส่วนที่ซ้ำ |
| N3 `TimeField` | ลบ `shared/time-field.tsx`, `lib/time-input.ts` |
| N4 `BottomNavigation` ปุ่มกลาง | ลบ `layout/mobile-navigation.tsx` |
| N5 `PageHeader` | ลบ `layout/page-header.tsx` |
| N6 sliding pill | ลบ `shared/sliding-pill.tsx`, CSS `data-state` ใน `globals.css`, ลดชั้นห่อใน `shared/segmented-control.tsx` |
| N7 / N15 `Chart` | ลบ `charts/CashFlowChart.tsx`, `MonthlyIncomeExpenseChart.tsx`, `ExpenseByCategoryChart.tsx`, `lib/chart-theme.ts`, dependency `recharts`; ย้าย `formatBaht` ใน `DailyExpenseTrendChart.tsx` ไปใช้ `formatAxis` |
| N8 เมนูย่อยตั้งค่า | ลบ `settings/section-navigation` และ `.scrollbar-hidden` ใน `globals.css` |
| N9 ไอคอน | ลบ 4 ตัวหมุนใน `shared/app-icons.tsx` (7 ไฟล์ import ใหม่) |
| N10 scrollbar dialog | ลบบล็อก `.dialog-scroll` ใน `globals.css` และ className `dialog-scroll` ใน `ui/dialog.tsx` |
| N11 `Select` | ลบ `ui/select.tsx`, `shared/field-select.tsx` (+test), ปรับ `shared/account-select.tsx` |
| N12 `Disclosure` bare/outlined | คืนกรอบการ์ดให้ `statement-import`, `bulk-*-panel`, `safe-to-spend-card` ตามที่รื้อไป |
| N13 `Checkbox labelHidden` | ย้ายช่องเลือกแถวใน `expenses/expense-table.tsx`, `incomes/income-table.tsx` |
| N14 ตัวเลือกการ์ด | ย้าย `settings/card-appearance-controls.tsx` (+ `.module.css`) |
| N16 `Tag` | ปรับ test `shared/active-filter-chips.test.ts` ตามข้อความที่ DS กำหนด |
| N17 `Drawer` guard | ลบ `useConfirmedAction` + ref ใน `shared/transaction-drawer.tsx` |
| N18 `ModalForm` | ลบ `DialogForm`, ตัวแยก header (`child.type`), `DialogScrollArea` ใน `ui/dialog.tsx`; ฟอร์มใน dialog ~16 ไฟล์เปลี่ยนชื่อ import |
| N19 `ConfirmDialog` | ลบ `shared/confirm-action-dialog.tsx`, `confirm-delete-dialog.tsx`, `ui/alert-dialog.tsx`; ลดโค้ดใน `hooks/use-confirmed-action.tsx` |
| N20 การ์ดตาราง | ลบ `shared/data-table-card.tsx`, `shared/table-pagination.tsx` |

### 6.7 ที่ vaultessed ทำเองเพราะยังไม่ได้ย้าย (ไม่ต้องรอ DS)

- `shared/action-feedback.tsx` → `Alert tone="success"` (DS มีแล้ว)
- `ui/button.tsx`, `ui/card.tsx`, `ui/input.tsx`, `ui/badge.tsx`, `ui/skeleton.tsx`, `ui/switch.tsx`, `ui/textarea.tsx`, `ui/progress.tsx`: ตรวจว่าเป็นแค่ตัวห่อหรือแต่งเพิ่ม ถ้าแค่ห่อให้ import จาก DS ตรง ๆ
