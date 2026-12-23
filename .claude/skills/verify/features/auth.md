# Auth — เข้าสู่ระบบผ่าน Workspace

## Sub-features

- ไม่มี session → ทุกหน้า redirect ไป `/auth/login` → หน้าเข้าสู่ระบบของ Workspace (`wds-workspace.vercel.app/login/`) → กลับมาที่แอป
- สมัคร ลืมรหัสผ่าน และเปลี่ยนรหัสผ่าน อยู่ที่ Workspace ทั้งหมด · `/settings/security` มีลิงก์ `/auth/account` ไปหน้านั้น
- `/auth/token` (header `x-wds-auth: 1`) ให้ token ของ session: 200 = เข้าสู่ระบบแล้ว, 401 = ยัง
- ไม่ได้ตั้งค่า sign-in → แอปแสดงข้อมูลตัวอย่าง
- ลบบัญชี (กรอบแดงบน `/settings/security`, พิมพ์อีเมลยืนยัน) — ยังไม่มี driver

## Driving it with the harness

`signIn(page)` ใน `session.mjs` ใช้ร่วมกันทุก helper:

- `local-stack.mjs`: `LOCAL_DEV_AUTH=1` ทุกคนเข้าสู่ระบบเป็นผู้ใช้ทดสอบทันที ไม่มีหน้า login และไม่ใช้รหัสผ่าน
- แอปที่ deploy แล้ว: กรอกฟอร์มของ Workspace ด้วย `verify.bot` + `VERIFY_PASSWORD` · เขียนข้อมูลลง production จริง ต้องถามผู้ใช้ก่อน

ตรวจ redirect แบบไม่ต้องเข้าสู่ระบบ:

```bash
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" https://vaultessed.vercel.app/
# คาดหวัง: 307 .../auth/login
```

## Gotchas

- บัญชี verify รหัสเพี้ยน → รัน `ensure-user.mjs` แล้วมันจะ reset ให้เอง (เขียนลงโปรเจกต์ที่ `.env.local` ชี้อยู่)
- `/auth/login` บน `npm run dev` เปล่า ๆ ไปที่ `/auth/error?reason=unconfigured` เพราะไม่มีค่า `WDS_AUTH_*`
