# Deep Research: ตรวจสอบความถูกต้องของ Vaultessed ในมุม Personal Finance & Accounting

รายงานนี้ประเมินสูตรคำนวณ โครงสร้างบัญชี และ flow การใช้งานจริงของ Vaultessed เทียบกับหลักบัญชีส่วนบุคคล (Cash vs Accrual) แอประดับสากล (YNAB, Monarch Money, PocketGuard, 50/30/20) และบริบทการเงินในประเทศไทย (เงินเดือนออกก่อนวันหยุด, ผ่อน 0%, SCB/PromptPay, หารค่าข้าว, กองทุน/เงินฉุกเฉิน)

---

## 1. สิ่งที่ Vaultessed ออกแบบได้ "ถูกต้องตามหลักการเงิน" แล้ว

- **Cash-first Safe-to-Spend ที่รัดกุม** ([safe-to-spend.ts](../src/lib/finance/safe-to-spend.ts)): ไม่เอาเงินเดือนในอนาคต (`expectedIncome`) มารวมในเงินที่ใช้ได้ตอนนี้ (แยกแสดงใน `projectedAfterIncome`), ตัดรายการอนาคตออก, และไม่ลบบิลค้างจ่ายทิ้งแม้ข้ามเดือน — ตรงกับวินัยแบบ PocketGuard / YNAB
- **แยก Transfer กับ Refund ออกจากรายรับ-รายจ่าย** ([snapshot.ts](../src/domain/finance/snapshot.ts), [finance-calc.ts](../src/lib/finance-calc.ts)): การโอนระหว่างบัญชีไม่ทำให้รายรับ/รายจ่ายพอง และเงินคืนหักออกจากรายจ่ายสุทธิ
- **โมเดลบัตรเครดิตแบบ Accrual + Transfer ที่ไม่นับซ้ำ** ([bill-payment-dialog.tsx](../src/components/bills/bill-payment-dialog.tsx), [safe-to-spend.ts](../src/lib/finance/safe-to-spend.ts)): รูดบัตรนับเป็นรายจ่ายตามหมวด จ่ายบิลบัตรเป็นเงินโอน และข้ามการกันเงินซ้ำสำหรับบิลที่ผูก `cardAccountId` ในโหมดบัญชี
- **งบประมาณ (`/budgets`) ตัดตามรอบเงินเดือนและหักเงินคืนถูกต้อง** ([budgets.ts](../src/lib/data/budgets.ts))
- **คำนวณด้วยหน่วยสตางค์ (Integer Satang)** ใน `finance-calc.ts`, `calendar.ts`, `account-activity.ts`, `installments.ts` ป้องกันทศนิยมเพี้ยน และ clamp วันที่ 29/30/31 ในเดือน ก.พ. ได้สะอาดไม่มีช่องโหว่

---

## 2. จุดบกพร่องทางบัญชีที่ "ผิดหลักการเงินจริง" (ควรแก้เร่งด่วน — High)

> [!CAUTION]
> **1. "เงินงอกลอยๆ" (Phantom Money) เมื่อมีรายการหรือโอนเงินหลังวันที่ Statement ล่าสุด**
> - ไฟล์: [account-activity.ts](../src/lib/account-activity.ts)
> - **ปัญหา:** `effectiveAccountBalance` คืนค่า `latestStatementBalance.balance` ตรงๆ โดย **ไม่บวก/ลบรายการและเงินโอนที่เกิดหลังวันที่ Statement**
> - **ตัวอย่างจริง:** Statement SCB จบวันที่ 20 ธ.ค. ยอด `฿25,000` → วันที่ 21 ธ.ค. กดเงินสดออก `฿5,000` (`โอน SCB → เงินสด`)
>   - บัญชีเงินสดเพิ่มขึ้น **`+฿5,000`**
>   - บัญชี SCB ยังค้างที่ **`฿25,000`** (ไม่ถูกลบ)
>   - ผลลัพธ์: `accountsTotal` และ `Safe-to-Spend` **เด้งขึ้น `+฿5,000` ฟรีๆ** (เกิดแบบเดียวกันตอนจ่ายบัตรเครดิตจากบัญชีธนาคารหลังวัน Statement)
> - **วิธีแก้ที่ถูกต้องตามหลักบัญชี:** ใช้ `latestStatementBalance` เป็น **จุดอ้างอิง (Anchor Checkpoint)** แล้วนำรายการและเงินโอนที่มีวันที่ `> stated.date` (ถึง `today`) มาบวก/ลบต่อจากยอด Statement

> [!WARNING]
> **2. เงินเดือนไทยออกก่อนวันหยุด (เช่น ออกวันที่ 23 แทน 25) ตกไปอยู่รอบก่อนหน้า**
> - ไฟล์: [payday-cycle.ts](../src/lib/payday-cycle.ts)
> - **ปัญหา:** `getPaydayCycleRange` ตัดวันที่แข็งทื่อ (`incomeDay = 25` → `25 พ.ย. – 24 ธ.ค.`) ทั้งที่ `paydayReceived` ใน `finance-calc.ts` ยืดหยุ่น `±7 วัน`
> - **ตัวอย่างจริง:** เงินเดือน `฿45,000` ออกปกติ 25 พ.ย. (เข้ารอบ ธ.ค.) แต่ 25 ธ.ค. ตรงวันหยุด บริษัทโอนเร็วเป็น **23 ธ.ค.** → ตกไปอยู่ในรอบ `25 พ.ย. – 24 ธ.ค.` ด้วย
>   - ผลลัพธ์: รอบ ธ.ค. แสดงรายรับ **`฿90,000` (2 เดือน)** และรอบ ม.ค. แสดงรายรับ **`฿0` (ติดลบหลอก)** ทั้งใน Dashboard, Calendar และ Reports
> - **วิธีแก้:** รองรับการผูก/ขยับรอบของรายการเงินเดือนที่เข้าก่อนกำหนด `1–5 วัน` หรือให้ผู้ใช้ระบุ/ปรับวันเริ่มต้นรอบจริงได้

> [!WARNING]
> **3. งวดผ่อนบนบัตรเครดิตถูกหักซ้ำ (Double-Count) ใน `Safe-to-Spend`**
> - ไฟล์: [safe-to-spend.ts](../src/lib/finance/safe-to-spend.ts), [installments.ts](../src/lib/installments.ts)
> - **ปัญหา:** ต่างจากบิลปกติ (ที่ข้าม `bill.cardAccountId` ในโหมดบัญชี), `UnpaidInstallment` ไม่ได้ส่ง `accountId` เข้า `safeToSpend` จึงหักงวดผ่อนซ้ำอีกแม้ยอดหนี้บัตรเครดิตจะหักออกจาก `liveBalance` ไปแล้ว
> - **ตัวอย่างจริง:** ผ่อนมือถือ `฿12,000` (0% × 4 เดือน = `฿3,000/เดือน`) บนบัตรเครดิต → `liveBalance` ถูกลดด้วยยอดหนี้บัตรอยู่แล้ว และ `upcomingBills` หักอีก `฿3,000`

> [!IMPORTANT]
> **4. `liveBalance` เอา "เงินฉุกเฉิน/เงินออม" กับ "หนี้บัตรเครดิตระยะยาว" มาปนกับ "เงินที่ใช้ได้ตอนนี้"**
> - ไฟล์: [account-activity.ts](../src/lib/account-activity.ts), [safe-to-spend.ts](../src/lib/finance/safe-to-spend.ts), [goals-content.tsx](../src/components/goals/goals-content.tsx)
> - **ปัญหา A (เสี่ยงใช้เงินฉุกเฉินเกินตัว):** `/goals` ไม่ได้ผูกกับบัญชีธนาคาร และบัญชีไม่มี flag `off-budget / savings` → มีเงินในบัญชี `฿100,000` (เป็นเงินฉุกเฉิน `฿60,000`) ระบบจะโชว์ว่าใช้ได้หมด `฿100,000` ถ้าไม่ได้กรอกซ้ำใน `safetyBuffer`
> - **ปัญหา B (สภาพคล่องเพี้ยนเมื่อมีหนี้ผ่อน 0%):** มีเงินสด `฿30,000` และหนี้ผ่อนบัตรเครดิตคงค้างรวม `-฿40,000` (แต่งวดนี้ถึงกำหนดจ่ายแค่ `฿4,000`) → `accountsTotal` รวมเป็น `-฿10,000` ทำให้ `Safe-to-Spend` ขึ้นสีแดงติดลบ `-฿10,000` ทั้งที่เงินสดจริงหลังจ่ายบิลงวดนี้เหลือ **`+฿26,000`**
> - **หลักการเงินที่ถูกต้อง:** แยกให้ชัดระหว่าง:
>   1. **Liquid Spendable Cash** (บัญชีใช้จ่าย − ยอดบัตรที่ถึงกำหนดจ่ายงวดนี้ − บิลใกล้ถึงกำหนด − เงินกันสำรอง) → ใช้คำนวณ **Safe-to-Spend**
>   2. **Assets vs Liabilities** (เงินสด + เงินออม/ลงทุน − หนี้บัตรรวม − ยอดผ่อนคงเหลือ) → ใช้คำนวณ **Net Worth (ความมั่งคั่งสุทธิ)**

---

## 3. จุดบอดทางบัญชีระดับกลาง (Medium)

1. **`Safe-to-Spend` ยุบหน้าต่างบิลเหลือแค่สิ้นเดือนถ้าไม่ได้กรอก `nextIncomeAmount`** ([safe-to-spend.ts](../src/lib/finance/safe-to-spend.ts)): ถ้าตั้ง `incomeDay = 25` แต่เว้นว่าง `nextIncomeAmount` พอถึงวันที่ 26 พ.ย. ระบบจะกันบิลแค่ถึง 30 พ.ย. (4 วัน) พลาดค่าเช่า `฿15,000` ที่ต้องจ่ายวันที่ 1 ธ.ค.
2. **จ่ายบิลข้ามงวดแล้วลบยอดค้างงวดเก่าหาย** ([finance-calc.ts](../src/lib/finance-calc.ts)): ใช้ `dueISO <= lastPaidDueDate` ตัวเดียว ถ้าค้างเดือน ต.ค. แล้วกดจ่ายเดือน พ.ย. ระบบจะถือว่า ต.ค. จ่ายแล้วด้วย (ควรเก็บรายการจ่ายแยกงวดเหมือน `installments`)
3. **เงินคืนข้ามรอบทำให้รายจ่ายเดือนถัดไปติดลบ & กลับเครื่องหมาย %MoM** ([snapshot.ts](../src/domain/finance/snapshot.ts)): ซื้อ `฿5,000` ปลายรอบ พ.ย. แล้วคืนเงินต้นรอบ ธ.ค. ทำให้รายจ่าย ธ.ค. ติดลบ และ `changeRatio` กลับเครื่องหมาย
4. **รายการ `pending` ไม่ถูกสะท้อนใน `Safe-to-Spend`** ([safe-to-spend.ts](../src/lib/finance/safe-to-spend.ts)): รายการที่ยังไม่ยืนยันไม่ลด `liveBalance` และไม่ขึ้นเตือน ทำให้ตัวเลขเงินที่ใช้ได้ดูสูงกว่าจริง
5. **บิลรายปี (Sinking Fund) ไม่มีระบบทยอยกันเงิน** ([safe-to-spend.ts](../src/lib/finance/safe-to-spend.ts)): ค่าประกันรถยนต์/ภาษี/ต่อทะเบียน `฿18,000/ปี` กัน `฿0` ตลอด 11 เดือน แล้วมากระชากติดลบในเดือนที่ 12 (ควรมีตัวเลือกทยอยกันเดือนละ `1/12`)
6. **ใช้ Float ธรรมดาใน `safe-to-spend.ts`** ([safe-to-spend.ts](../src/lib/finance/safe-to-spend.ts)) และ **ตรวจจับเงินเดือนเฉพาะหมวด `"เงินเดือน"`** ([finance-calc.ts](../src/lib/finance-calc.ts)) ทำให้คนทำฟรีแลนซ์/ค้าขายไม่ได้รับการนับว่าเงินเข้าแล้ว

---

## 4. ช่องว่างด้านฟีเจอร์ Personal Finance (เทียบมาตรฐานสากล & บริบทไทย)

| หัวข้อ | สถานะปัจจุบันใน Vaultessed | แนวทางมาตรฐาน Personal Finance |
|---|---|---|
| **Net Worth (ความมั่งคั่งสุทธิ)** | ยังไม่มี (รวม cash กับหนี้บัตรเป็นเลขเดียว) | แยก **Assets** (Cash + Savings + Investments) − **Liabilities** (Card Debt + Remaining Installments) |
| **Savings Rate % (อัตราการออม)** | ยังไม่แสดงใน `/reports` | แสดง `(รายรับ − รายจ่าย) / รายรับ` ทุกเดือน และแยกเงินโอนเข้าบัญชีออม/ลงทุน (`Kept`, `MAKE`, `SSF/RMF/ThaiESG`) |
| **Fixed vs Variable (50/30/20)** | แยกแค่ 9 หมวดตายตัว | แบ่งกลุ่ม **Fixed/Needs** vs **Variable/Wants** vs **Savings** เพื่อให้รู้ว่าลดรายจ่ายตรงไหนได้จริง |
| **Emergency Fund Runway** | เดาตัวเลขเป้าหมายเองใน `/goals` | คำนวณอัตโนมัติจาก `ยอดเงินฉุกเฉิน ÷ รายจ่ายจำเป็นเฉลี่ย/เดือน` (เช่น อยู่ได้กี่เดือน) |
| **หารค่าข้าว / โอน PromptPay คืน** | ต้องกดเชื่อม refund ทีละรายการ | รองรับ quick-link หลายรายการเงินเข้าที่คืนให้รายจ่ายก้อนเดียว |
| **ธนาคารไทย** | รองรับเฉพาะ SCB EASY PDF | ขยาย parser สู่ K PLUS, BBL, Krungthai, TTB และ TrueMoney/ShopeePay |
| **หมวดหมู่เพิ่มเติม** | ตายตัว 9 หมวด ([constants.ts](../src/lib/constants.ts)) | เพิ่มหมวดที่ใช้บ่อยในไทย (ประกัน/ภาษี, ครอบครัว/ให้พ่อแม่, สัตว์เลี้ยง, ออม/ลงทุน) |

---

## ลำดับความสำคัญที่แนะนำหากจะปรับปรุงต่อ

1. **เฟส 1 (ความถูกต้องทางบัญชี — ห้ามพลาด):**
   - แก้ `effectiveAccountBalance` ให้บวก/ลบรายการหลังวัน Statement (แก้บั๊กเงินงอกลอยๆ)
   - แก้ `Safe-to-Spend`: ไม่หักงวดผ่อนบัตรซ้ำ, ไม่ยุบ `windowEnd` เมื่อไม่กรอก `nextIncomeAmount`, เปลี่ยนมาใช้ satang integer, และเตือนรายการ `pending`
   - ป้องกัน `changeRatio` กลับเครื่องหมายเมื่อมี refund ข้ามรอบ
2. **เฟส 2 (โครงสร้าง Personal Finance ที่สมบูรณ์):**
   - เพิ่มประเภทบัญชี `savings` / `investment` (หรือ flag `off-budget` ไม่รวมใน `Safe-to-Spend`)
   - แยกแสดง **Safe-to-Spend (สภาพคล่อง)** ออกจาก **Net Worth (ทรัพย์สิน − หนี้สิน)**
   - เพิ่ม **Savings Rate %** และ **Emergency Fund Runway** ใน `/reports` และ `/goals`
3. **เฟส 3 (บริบทชีวิตจริงคนไทย):**
   - รองรับเงินเดือนออกก่อนวันหยุด, Sinking fund สำหรับบิลรายปี, และขยาย bank statement parser
