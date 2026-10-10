# Expense tracking — บันทึก/แก้ไข/ลบรายจ่าย

## Sub-features

- เพิ่มรายจ่าย (ฟอร์ม: จำนวน, วันที่, ร้าน ≤100, หมวด, วิธีจ่าย, หมายเหตุ ≤200 · แหล่งที่มาระบบตั้งเอง: ใหม่ = เว็บ, แก้ไข = คงค่าเดิม)
- รายการโหลดทีละเดือน (ค่าเริ่มต้น = เดือนปัจจุบัน, ย้อนได้ 11 เดือน) · กรองสถานะ "รอตรวจสอบ" = ทุกเดือน · ตารางแสดงทีละ 50 แถว + ปุ่ม "แสดงเพิ่ม"
- แก้ไข/ลบ (RowActions ต่อแถว, ลบมี confirm dialog)
- สถานะ: รอตรวจสอบ / ยืนยันแล้ว / ยกเลิก — ยืนยัน/แก้ไข/ยกเลิกรายการรอตรวจได้ที่ /pending (เมนู "รอตรวจสอบ" มีตัวเลขจำนวน; บนมือถืออยู่ที่ไอคอนกล่องบนหัวจอ)
- เฉพาะ "confirmed" เท่านั้นที่นับเข้ายอดรวม

## How to get to it (user POV)

เมนูซ้าย "รายจ่าย" → ปุ่ม "เพิ่มรายจ่าย" → กรอกฟอร์ม → บันทึก

## Driving it with the harness

`drive.mjs` ขั้น 4-5 ครอบคลุมการเพิ่มเต็ม flow (จนเห็นแถว "verify drive")
และเก็บ `evidence/expenses-*.png`

`node .claude/skills/verify/helpers/drive-expenses-month.mjs` — ตัวเลือกเดือน,
pending ข้ามเดือน, แสดงเพิ่ม, ฟอร์มไม่มีช่องแหล่งที่มา + maxlength
(seed แถว note = "month-drive" ด้วย service key แล้วลบทิ้งเสมอ)

`node .claude/skills/verify/helpers/drive-pending.mjs` — สร้างรายการรอตรวจ 3 แถว
ผ่านฟอร์มจริง ("d2 pending …") → แถบบนแดชบอร์ด + ตัวเลขในเมนู → /pending
ยืนยัน / แก้ไขเป็นยืนยันแล้ว / ยกเลิก จนเห็น "ไม่มีรายการรอตรวจสอบ" → เช็คสถานะใน DB
แล้วลบแถวของตัวเองทิ้ง (ในนามบัญชี verify)

ตรวจว่าเขียนลง DB จริง (side effect ไม่ใช่แค่ UI):

```bash
node --input-type=module -e "
import { readFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync('.env.local','utf8').split('\n').filter(l=>l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')).trim(), l.slice(l.indexOf('=')+1).trim()]));
const r = await fetch(env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/expenses?select=id,merchant_or_note&merchant_or_note=eq.verify%20drive&order=created_at.desc&limit=1', { headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY } });
console.log(await r.json());"
// คาดหวัง: แถวล่าสุด merchant_or_note = "verify drive"
```

## Gotchas

- หมวดหมู่เป็น base-ui Select ไม่ใช่ `<select>` — ต้องคลิก trigger
  (`#expense-category`) แล้วคลิก `[role=option]` ไม่ใช่ `page.selectOption`
- ปุ่ม submit อยู่ใน dialog: `div[role=dialog] button[type=submit]`
- react-hooks/set-state-in-effect เป็น error-level lint ของ repo —
  ถ้าแตะ state ใน effect ให้ใช้ key-remount แทน
