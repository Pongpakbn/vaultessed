# Auth — สมัคร/เข้าสู่ระบบ

## Sub-features

- เข้าสู่ระบบด้วยอีเมล+รหัสผ่าน (Supabase Auth, confirm-email ปิดอยู่)
- สมัครสมาชิกใหม่ (`/register`) — ได้ session ทันที
- ไม่มี session → redirect ไป `/login` (proxy + layout guard)
- Supabase ไม่ตั้งค่า → ฟอร์มแสดงข้อความอธิบาย ไม่แกล้งสำเร็จ

## How to get to it (user POV)

เปิด `/login` → กรอกอีเมล/รหัส → เข้าสู่ระบบ → ไปหน้าแดชบอร์ด

## Driving it with the harness

`drive.mjs` ขั้นแรกคือ login (บัญชี verify.bot จาก ensure-user.mjs):

```bash
node .claude/skills/verify/helpers/ensure-user.mjs
node .claude/skills/verify/helpers/drive.mjs   # ขั้น 1 = login → /
```

ตรวจ redirect แบบไม่ต้อง login:

```bash
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" http://localhost:4000/
# คาดหวัง: 307 .../login
```

## Gotchas

- Supabase rate-limit การส่งอีเมล ~2 ครั้ง/ชม. — แต่ confirm-email ปิดอยู่
  จึงไม่มีการส่งอีเมลตอนสมัคร
- บัญชี verify ถ้ารหัสเพี้ยน รัน `ensure-user.mjs` แล้วมันจะ reset ให้เอง
  (นี่คือบทเรียนจากบัญชี e2e เก่าที่รหัสใช้ไม่ได้แล้ว)
