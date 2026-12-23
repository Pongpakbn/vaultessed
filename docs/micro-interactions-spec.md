# Micro-Interactions Technical Design Spec (Vaultessed)

เอกสารสเปกสำหรับสร้างชุด **Zero-Dependency Micro-Interaction Components** ของ Vaultessed เอง เพื่อให้แอปดูลื่นไหล มีชีวิตชีวาแบบแอปการเงินยุคใหม่ โดยยังคงน้ำหนักเบา ผ่าน WDS Lint/Stylelint 100% และรองรับทั้ง Light/Dark Mode และ Accessibility

---

## 1. Architecture & WDS Guardrails (ข้อกำหนดสถาปัตยกรรม)

1. **Zero Heavy Animation Dependencies**
   - ใช้ **React + Inline SVG + CSS Transitions/Transforms + Pointer Events** ล้วน (ห้ามเพิ่ม `framer-motion`, `gsap` หรือ library แอนิเมชันขนาดใหญ่)
   - สำหรับการขยับความถี่สูง (เช่น pointer scrubbing, 3D tilt) ให้เขียนค่าผ่าน CSS Custom Properties บน `ref.current.style.setProperty(...)` หรือใช้ `requestAnimationFrame` เพื่อไม่ให้เกิด React re-render ทุกเฟรม
2. **Strict `@pongpakbn/tokens` Semantic Compliance**
   - ห้ามใช้สี `#hex`, `rgb()`, `hsl()`, `oklch()`, `color-mix()` หรือ Tailwind raw palette (`bg-white`, `text-gray-500`, `bg-blue-600`) เพื่อให้ผ่าน `@pongpakbn/stylelint-config` และ ESLint `wds/color-utility-role`
   - ห้ามใช้ Tailwind arbitrary values (`text-[13px]`, `w-[240px]`, `z-[5]`) เพื่อให้ผ่าน `wds/no-arbitrary-values` และ `src/styles/design-rules.test.ts` — หากต้องการค่าเฉพาะของแอนิเมชัน (เช่น keyframe, `transform-style: preserve-3d`, `perspective`) ให้วางใน CSS Module (`*.module.css`) และใช้ WDS motion/layer tokens (`var(--wds-motion-duration-*)`, `var(--wds-motion-easing-*)`, `var(--wds-layer-*)`)
   - ใช้ `tabular-nums` เสมอสำหรับตัวเลขเงินบาท (`฿`) เพื่อป้องกันตัวเลขกระตุกซ้าย–ขวาขณะเปลี่ยนค่า
3. **Accessibility & Reduced Motion (บังคับทุกคอมโพเนนต์)**
   - เคารพ `prefers-reduced-motion: reduce` เสมอ (ปิดแอนิเมชันกลิ้ง/พลิก และสลับเป็นค่าปลายทางทันที; ทำงานร่วมกับกฎ global ใน `src/app/globals.css`)
   - รองรับ Keyboard navigation (`Tab`, `ArrowLeft`/`ArrowRight`, `Enter`/`Space`) และ `wds-focus-ring`
   - ใช้ `aria-live="polite"` หรือข้อความที่ screen reader อ่านรู้เรื่องโดยไม่อ่านทีละหลัก (เช่น สำหรับ `RollingCounter` ให้ซ่อนหลักที่กลิ้งด้วย `aria-hidden="true"` และใส่ค่าจริงไว้ใน `<span className="sr-only">`)

---

## 2. Core 4 Components (คอมโพเนนต์หลัก 4 ตัว)

### 2.1 `ActivityRibbon` — Scrubbable SVG Sparkline

เส้นกราฟกระแสเงินสด/ยอดคงเหลือแบบลากนิ้วหรือเลื่อนเมาส์ดูย้อนหลังได้ทันที พร้อม crosshair แนวตั้งและแสดงส่วนต่าง (`delta`) เทียบกับจุดก่อนหน้า

- **Proposed File Path:** `src/components/shared/activity-ribbon.tsx` (+ `activity-ribbon.module.css` สำหรับ transition ของ crosshair/dot)
- **TypeScript Props Interface:**
  ```ts
  export type ActivityPoint = {
    /** ISO date (YYYY-MM-DD) or short label */
    date: string;
    label: string;
    value: number;
  };

  export type ActivityRibbonProps = {
    data: readonly ActivityPoint[];
    /** Accessible chart name, e.g. "แนวโน้มกระแสเงินสด 30 วัน" */
    label: string;
    /** Value formatter (default: formatCurrency) */
    formatValue?: (value: number) => string;
    /** Tone of the line & area tint */
    tone?: "brand" | "positive" | "negative";
    /** Called when user scrubs to a point (null on pointer leave) */
    onScrub?: (point: ActivityPoint | null, delta: number | null) => void;
    className?: string;
  };
  ```
- **Interaction Behavior:**
  - **Pointer / Touch Scrubbing:** ใช้ `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerLeave` พร้อม `touch-action: pan-y` เพื่อไม่ให้ขัดขวางการ scroll หน้าจอบนมือถือ; คำนวณ index ใกล้สุดจาก `(clientX - rect.left) / rect.width`
  - **Keyboard Scrubbing:** `tabIndex={0}` + `role="slider"` (หรือ `aria-roledescription="interactive chart"`), กด `ArrowLeft` / `ArrowRight` เพื่อเลื่อนจุดทีละวัน, `Home` / `End` ไปจุดแรก/สุดท้าย
  - **Live Delta:** แสดงวันที่, ยอด ณ จุดนั้น (`tabular-nums`), และส่วนต่างจากจุดก่อนหน้า (`+฿1,200` / `−฿450`) ด้านบนขวาของ ribbon
  - **Reduced Motion:** Crosshair และจุด active ย้ายตำแหน่งทันทีโดยไม่ transition
- **WDS Token Mapping:**
  - Line stroke: `var(--wds-color-chart-categorical-1)` (`brand`), `var(--wds-color-chart-positive)` (`positive`), `var(--wds-color-chart-negative)` (`negative`)
  - Area fill: `<linearGradient>` จากสีเส้น (`stopOpacity={0.22}`) ถึง `0`
  - Crosshair: `var(--wds-color-chart-axis)` (`strokeDasharray="3 3"`)
  - Active dot: `fill: var(--wds-color-surface-card)`, `stroke` สีเดียวกับเส้น
  - Delta text: `text-feedback-success-foreground` / `text-feedback-danger-foreground`
- **Vaultessed Integration Points:**
  - **Dashboard (`src/app/(app)/page.tsx`):** การ์ดพรีวิวกระแสเงินสด (Cash-Flow sparkline) ด้านล่าง Safe-to-Spend
  - **Wallet Detail (`src/components/wallet/wallet-detail-content.tsx`):** ประวัติยอดคงเหลือรายวันของบัตร/บัญชีในแท็บ `overview`

---

### 2.2 `RollingCounter` — Odometer Currency Digits

ตัวเลขเงินบาทแบบกลิ้งขึ้น–ลงทีละหลัก (odometer) เมื่อยอดเปลี่ยน เช่น ตอนเพิ่มรายจ่ายเงินสด สลับเดือน หรืออัปเดตตัวกรอง

- **Proposed File Path:** `src/components/shared/rolling-counter.tsx` (+ `rolling-counter.module.css`)
- **TypeScript Props Interface:**
  ```ts
  export type RollingCounterProps = {
    /** Numeric value in THB */
    value: number;
    /** Show explicit + / − sign (default: false) */
    signed?: boolean;
    /** Decimal digits (default: 2) */
    decimals?: 0 | 2;
    /** Override currency prefix (default: "฿") */
    currency?: string;
    className?: string;
  };
  ```
- **Interaction Behavior:**
  - Format ด้วย `Intl.NumberFormat("th-TH", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })`
  - แยก string เป็นตัวอักษร: เครื่องหมาย (`฿`, `,`, `.`, `−`, `+`) แสดงนิ่ง ส่วนตัวเลข `0–9` แต่ละหลักเรนเดอร์เป็นคอลัมน์ `0\n1\n...\n9` ภายใน `overflow: hidden; height: 1em` แล้วเลื่อนด้วย `transform: translateY(calc(var(--digit) * -10%))`
  - ใช้ `transition: transform var(--wds-motion-duration-moderate) var(--wds-motion-easing-standard)`
  - **Accessibility:** ใส่ `<span className="sr-only">{formatted}</span>` และซ่อนคอลัมน์ตัวเลขด้วย `aria-hidden="true"` เพื่อไม่ให้ screen reader อ่านเลขซ้ำทุกหลัก
  - **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` ปิด transition (หรือเรนเดอร์ `{formatted}` ตรงๆ)
- **WDS Token Mapping:**
  - สืบทอดสีจาก parent (`color: inherit`) เพื่อให้ใช้ได้ทั้งบน `StatCard tone="inverse"` (`text-text-inverse`), `WalletCard`, และ `NetWorth` (`text-feedback-success-foreground` / `text-feedback-danger-foreground`)
  - บังคับ `tabular-nums` บน wrapper
- **Vaultessed Integration Points:**
  - **`src/components/dashboard/safe-to-spend-card.tsx`:** ยอดฮีโร่ `เงินที่ใช้ได้ตอนนี้` (`r.safeToSpend`)
  - **`src/app/(app)/reports/page.tsx`:** ยอด `ความมั่งคั่งสุทธิ (Net Worth)` และ `SummaryCards`
  - **`src/components/wallet/wallet-card.tsx`:** ยอดคงเหลือ / ยอดค้างชำระบนหน้าบัตร

---

### 2.3 `ContextMeter` — Interactive Segmented Proportional Bar

แถบสัดส่วนแบบแบ่งหลายช่วง (stacked horizontal bar) ที่ชี้เมาส์หรือกด Tab เพื่อโฟกัสแต่ละช่วงแล้วเน้น highlight พร้อมแสดงรายละเอียด (ยอด + เปอร์เซ็นต์)

- **Proposed File Path:** `src/components/shared/context-meter.tsx` (+ `context-meter.module.css`)
- **TypeScript Props Interface:**
  ```ts
  export type ContextMeterSegment = {
    id: string;
    label: string;
    value: number;
    tone: "brand" | "success" | "warning" | "danger" | "neutral" | "info";
    hint?: string;
  };

  export type ContextMeterProps = {
    segments: readonly ContextMeterSegment[];
    /** Accessible label for the meter group */
    label: string;
    /** Optional denominator; defaults to sum of positive segment values */
    total?: number;
    formatValue?: (value: number) => string;
    /** Show interactive legend pills below the bar (default: true) */
    showLegend?: boolean;
    className?: string;
  };
  ```
- **Interaction Behavior:**
  - คำนวณความกว้างแต่ละช่วงเป็น `%` จาก `total` (ใช้ satang integer กันปัดเศษหลุด 100%)
  - **Hover / Focus Synchronization:** ชี้ที่แถบหรือปุ่มใน Legend จะ highlight ช่วงนั้น (dim ช่วงอื่นเล็กน้อยด้วย CSS) และแสดงแถวรายละเอียดด้านบน/ล่าง: `ชื่อช่วง · ฿จำนวน (XX.X%)`
  - **Keyboard Accessible:** แต่ละช่วงใน Legend เป็น `<button type="button">` ที่โฟกัสได้ด้วย `Tab` พร้อม `wds-focus-ring`
  - **Reduced Motion:** ปิด width/opacity transition เมื่อผู้ใช้เปิด reduced motion
- **WDS Token Mapping:**
  - Track background: `bg-background-subtle` (`border border-border-subtle dark:border-disabled-border`)
  - Segment fills:
    - `brand` → `bg-chart-categorical-1`
    - `success` → `bg-feedback-success-solid`
    - `warning` → `bg-feedback-warning-solid`
    - `danger` → `bg-feedback-danger-solid`
    - `info` → `bg-feedback-info-solid`
    - `neutral` → `bg-chart-neutral`
  - Legend text: `text-text-primary` (active) / `text-text-secondary` (inactive)
- **Vaultessed Integration Points:**
  - **`src/components/dashboard/safe-to-spend-card.tsx`:** สัดส่วน `เงินที่ใช้ได้` vs `บิลและงวดผ่อน` vs `เงินสำรอง` vs `เงินออมตามแผน` (เสริมหรือแทนที่โดนัทบนหน้าจอแคบ)
  - **`src/components/budgets/budgets-content.tsx`:** แถบสรุปภาพรวมงบประมาณทุกหมวดเทียบยอดรวมเดือนนี้
  - **`src/app/(app)/reports/page.tsx`:** แถบสัดส่วนใน `ความมั่งคั่งสุทธิ (Net Worth)` แสดง `สภาพคล่อง` + `ออม/ลงทุน` เทียบกับ `หนี้สิน`

---

### 2.4 `WalletFlipCard` — Enhanced 3D Card Flip

ต่อยอดจาก `TiltCard` (`src/components/wallet/tilt-card.tsx`) และ `WalletCardBack` (`src/components/wallet/wallet-card.tsx`) ที่มีอยู่แล้ว ให้พลิกดูหลังบัตรได้อย่างชัดเจนทั้งบน Desktop, Mobile และ Keyboard โดยยังคงเอฟเฟกต์ 3D tilt + glare เดิม

- **Proposed File Path:** ขยาย `src/components/wallet/tilt-card.tsx` (+ `tilt-card.module.css`) และ `src/components/wallet/wallet-card.tsx`
- **TypeScript Props Interface (extension on `TiltCard`):**
  ```ts
  export type TiltCardProps = {
    front: ReactNode;
    back?: ReactNode;
    className?: string;
    active?: boolean;
    /** Controlled flip state (optional; uncontrolled if omitted) */
    flipped?: boolean;
    onFlippedChange?: (flipped: boolean) => void;
    /** Show a subtle corner flip affordance button (default: true when `back` is set) */
    showFlipHint?: boolean;
  };
  ```
- **Interaction Behavior:**
  - **Discoverable Trigger:** ปรับปุ่ม `พลิกบัตร` ใน `tilt-card.tsx:57` จาก `sr-only` ให้เป็นปุ่มมุมล่างขวาขนาดกะทัดรัด (มีไอคอนหมุน/พลิก + `aria-pressed={flipped}`) เพื่อให้ผู้ใช้มือถือและเดสก์ท็อปรู้ทันทีว่าบัตรพลิกได้
  - **Keyboard Support:** รองรับกด `Space` หรือ `Enter` เมื่อโฟกัสที่ปุ่มพลิกบัตร และป้องกัน click bubbling ซ้ำกับ container
  - **Back Face Content (`WalletCardBack`):** แสดงวันตัดรอบ (`statementDay`), วันครบกำหนด (`dueDay`), เลขท้าย 4 หลัก (`maskedNumber`), และสรุปจำนวนบิล/งวดผ่อนที่ผูกกับบัตรใบนี้ (`billsForAccount` / `plansForAccount`)
  - **Reduced Motion:** เปลี่ยนจาก `rotateY(180deg)` 3D animation เป็นการสลับหน้าบัตรทันที (`transition: none`)
- **WDS Token Mapping:**
  - Flip hint button: `bg-surface-card/90 text-text-primary border border-border-default dark:border-disabled-border wds-focus-ring`
  - Glare & card surface: คง `data-theme="dark"` และ `.wallet-sheen` / `.glare` ตาม token เดิม
- **Vaultessed Integration Points:**
  - **`src/components/wallet/wallet-detail-content.tsx`:** บัตรหลักบนหน้า `/wallet/[id]` (ส่งข้อมูลสรุปบิลและงวดผ่อนเข้า `WalletCardBack`)

---

## 3. Optional Nice-to-Have Components (ส่วนเสริมในอนาคต)

### 3.1 `SlideCommit` — Slide-to-Confirm Guard
- **Proposed Path:** `src/components/shared/slide-commit.tsx`
- **Use Case:** ใช้ยืนยันคำสั่งที่มีผลกระทบสูงบนมือถือ เช่น ยืนยันการนำเข้า Statement หลายสิบรายการ (`src/components/statements/statement-import.tsx`) หรือยืนยันการลบบัญชี (`src/components/settings/delete-account-section.tsx`)
- **Behavior:** ลาก thumb ไปขวาเกิน `85%` เพื่อ commit (Pointer Capture + spring-back เมื่อปล่อยก่อนถึงเป้า); บนคีย์บอร์ดหรือ `prefers-reduced-motion` แสดง/รองรับการกด `Enter`/`Space` บนปุ่มมาตรฐานทดแทนเพื่อให้ใช้งานได้ทุกคน
- **Tokens:** Track `bg-background-subtle border-border-default`, fill `bg-action-primary-default` (หรือ `bg-action-danger-default` สำหรับ destructive), thumb `bg-surface-card text-text-primary shadow-raised`

### 3.2 `SwipeToast` — Swipe-to-Dismiss Enhancement
- **Proposed Path:** เสริมผ่าน `src/components/ui/sonner.tsx` และ `src/app/globals.css`
- **Note:** `@pongpakbn/ui` `Toaster` ใช้ Radix Toast ซึ่งรองรับ swipe-to-dismiss ในตัวอยู่แล้ว (`sonner.tsx:7`); สามารถเพิ่ม CSS subtle translate/opacity feedback ระหว่างลากผ่าน `[data-swipe="move"]` / `[data-swipe="end"]` โดยใช้ `--radix-toast-swipe-move-x` และเคารพ `prefers-reduced-motion`

---

## 4. Implementation Checklist & Verification

เมื่อเริ่มลงมือพัฒนาแต่ละคอมโพเนนต์ ให้ตรวจสอบตามลำดับนี้:

- [ ] ไม่มี dependency ใหม่ใน `package.json`
- [ ] ใช้เฉพาะ WDS semantic tokens (`var(--wds-color-*)`, `var(--wds-motion-*)`, `var(--wds-layer-*)`) — ไม่มี `#hex`, `rgb()`, หรือ Tailwind arbitrary values
- [ ] ตัวเลขเงินทุกจุดใช้ `tabular-nums` และ `formatCurrency` / `Intl.NumberFormat("th-TH")`
- [ ] ทดสอบ `prefers-reduced-motion: reduce` และการใช้งานด้วยคีย์บอร์ดล้วน (`Tab`, `Arrow`, `Enter`/`Space`)
- [ ] เขียน unit test สำหรับ pure math (เช่น `ActivityRibbon` index/delta math, `ContextMeter` satang percentage rounding)
- [ ] รันคำสั่งตรวจสอบครบชุด:
  ```bash
  npm run typecheck
  npm run lint
  npm test
  ```
- [ ] ตรวจสอบภาพจริงทั้ง **Light Mode** และ **Dark Mode** บน `/`, `/reports`, `/wallet/[id]`, และ `/budgets` (เช็คความคมชัดของเส้นกราฟ, border ใน `#27272a` modal/drawer, และ contrast ≥ 4.5:1)
