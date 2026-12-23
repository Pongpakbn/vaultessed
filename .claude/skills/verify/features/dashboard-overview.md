# Dashboard overview — ภาพรวมเดือน + กราฟ

## Sub-features

- การ์ดสรุป: รายรับ/รายจ่าย/คงเหลือของเดือนที่เลือก (confirmed เท่านั้น) · บรรทัดล่างของรายรับ/รายจ่าย = จำนวนรายการ + ยอดรวมเดือนที่แล้ว
- Safe-to-Spend (ตั้งค่า buffer ก่อน มี fallback UI)
- กราฟ 5 ตัว (recharts, lazy-load): รายเดือน, หมวดหมู่, รายวัน, cash flow, งบ
- แถบ "มี N รายการรอตรวจสอบ" (ขึ้นเฉพาะเมื่อมี) ลิงก์ไป /pending · บิลถัดไป + ค่าใช้จ่ายล่าสุด
- เปลี่ยนเดือน (Select บนหัวเพจ)

## How to get to it (user POV)

เข้าสู่ระบบ → หน้าแรกคือแดชบอร์ด

## Driving it with the harness

`drive.mjs` ขั้น 2-3 ครอบคลุม: รอการ์ด "Income this cycle" มียอดเงิน แล้วไป /reports รอการ์ด "Net"
นับ `svg.recharts-surface` ≥ 2 แล้วถ่ายภาพ `evidence/dashboard-*.png`

เปลี่ยนเดือน: คลิก trigger ของ Select เดือน (ใน PageHeader action)
แล้วเลือกเดือนอื่น — ตัวเลขสรุปต้องเปลี่ยนตาม (เดือนว่าง = 0)

## Gotchas

- กราฟโหลดแบบ dynamic (ssr:false) — หลัง login ต้องรอ ~1.5s
  ก่อนนับ SVG ไม่งั้นได้ 0
- ตีนวัน: 00:00-07:00 กทม. ปฏิทินการเงินถูกคำนวณจากวันที่ BKK เสมอ
  (แก้มาแล้วใน commit 6c924ae — ถ้าเลขเพี้ยนตอนเที่ยงคืน นั่นคือ regression)
