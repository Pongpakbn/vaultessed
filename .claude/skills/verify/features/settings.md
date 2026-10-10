# การตั้งค่า (settings)

## Sub-features

- หน้าเดียวแบบซ้าย-ขวา: `src/app/(app)/settings/layout.tsx` มีหัว "ตั้งค่า" + รายการหมวด (`nav[aria-label='หมวดการตั้งค่า']`, ตัวที่เลือก `aria-current="page"`) + การ์ดเนื้อหาหมวดเดียว (หัวการ์ด `#settings-panel-title`) · หมวดทั้งหมดอยู่ใน `SETTINGS` (`src/components/settings/settings-sections.ts`)
- ต่ำกว่า `lg` รายการหมวดเป็นแถบแท็บเลื่อนแนวนอน หมวดที่เลือกเลื่อนเข้ามาให้เห็นเอง
- หมวด: `/settings` โปรไฟล์และบัญชี (ชื่อผู้ใช้ อีเมล ออกจากระบบ ชื่อที่แสดง) · `/settings/security` เปลี่ยนรหัสผ่าน + ลบบัญชี · `/settings/finance` · `/settings/notifications` · `/settings/integrations` · `/settings/appearance` ธีม · `/settings/about`
- เปลี่ยนรหัสผ่าน: server action `changePassword` (`src/lib/auth-actions.ts`) ตรวจรหัสปัจจุบันด้วย `signInWithPassword` กับอีเมลของ session ก่อน แล้ว `updateUser` · ผิด → "รหัสผ่านปัจจุบันไม่ถูกต้อง" ที่ช่อง `#current-password` · สำเร็จ → "เปลี่ยนรหัสผ่านแล้ว" และล้างทุกช่อง
- โหมดทดลอง (ไม่มี Supabase env): ฟอร์มรหัสผ่านแสดงแต่กดไม่ได้ พร้อมคำอธิบาย · ไม่มีส่วนลบบัญชี

## Driving it with the harness

```bash
node .claude/skills/verify/helpers/drive-settings.mjs [baseUrl]
```

เปิดทุกหมวดตรง ๆ และสลับในแอปที่ 1440 กับ 375 · สลับธีมที่ `/settings/appearance` แล้วคืนค่าเดิม · เปลี่ยนรหัสบัญชี verify เป็นรหัสสุ่มแล้วเปลี่ยนกลับ (ถ้าขั้นไหนพัง `finally` ใช้ admin API คืนรหัสเดิม) · ออกจากระบบแล้วเข้าใหม่ · ภาพไปที่ `evidence/` หรือ `VERIFY_EVIDENCE_DIR`

ลบบัญชีอยู่ใน `drive-account.mjs` (ผู้ใช้ทิ้ง)

## Gotchas

- `next dev --webpack` (เช่นใน worktree) rebuild ทุกครั้งที่มีไฟล์ใหม่ในโปรเจกต์ ภาพที่ helper เขียนลง `evidence/` จึงชนกับ request ถัดไป: server action ตอบ 500 "Unexpected end of JSON input" หรือ RSC ได้ 307 · ตั้ง `VERIFY_EVIDENCE_DIR` เป็นโฟลเดอร์นอกโปรเจกต์
- รหัสผ่านทดสอบไม่ขึ้นใน terminal ของ `next dev` เพราะ `logging.serverFunctions: false` ใน `next.config.ts`
