# การตั้งค่า (settings)

## Sub-features

- หน้าเดียวแบบซ้าย-ขวา: `src/app/(app)/settings/layout.tsx` มีหัว "ตั้งค่า" + รายการหมวด (`nav[aria-label='หมวดการตั้งค่า']`, ตัวที่เลือก `aria-current="page"`) + การ์ดเนื้อหาหมวดเดียว (หัวการ์ด `#settings-panel-title`) · หมวดทั้งหมดอยู่ใน `SETTINGS` (`src/components/settings/settings-sections.ts`)
- ต่ำกว่า `lg` รายการหมวดเป็นแถบแท็บเลื่อนแนวนอน หมวดที่เลือกเลื่อนเข้ามาให้เห็นเอง
- หมวด: `/settings` โปรไฟล์และบัญชี (ชื่อผู้ใช้ อีเมล ออกจากระบบ ชื่อที่แสดง) · `/settings/security` ลิงก์รหัสผ่าน + ลบบัญชี · `/settings/finance` · `/settings/about` · `/settings/appearance` (ธีมสลับด้วยปุ่มบนแถบหัวได้ด้วย)
- รหัสผ่านอยู่ที่บัญชี Workspace: `/settings/security` มีลิงก์ `/auth/account`
- โหมดทดลอง (ไม่มี Supabase env): ลิงก์รหัสผ่านบอกให้เข้าสู่ระบบก่อน · ไม่มีส่วนลบบัญชี

## Driving it with the harness

```bash
node .claude/skills/verify/helpers/drive-settings.mjs [baseUrl]
```

เปิดทุกหมวดตรง ๆ และสลับในแอปที่ 1440 กับ 375 · สลับธีมด้วยปุ่มบนแถบหัวแล้วคืนค่าเดิม · ไม่แก้ข้อมูล · ภาพไปที่ `evidence/` หรือ `VERIFY_EVIDENCE_DIR`

## Gotchas

- `next dev --webpack` (เช่นใน worktree) rebuild ทุกครั้งที่มีไฟล์ใหม่ในโปรเจกต์ ภาพที่ helper เขียนลง `evidence/` จึงชนกับ request ถัดไป: server action ตอบ 500 "Unexpected end of JSON input" หรือ RSC ได้ 307 · ตั้ง `VERIFY_EVIDENCE_DIR` เป็นโฟลเดอร์นอกโปรเจกต์
