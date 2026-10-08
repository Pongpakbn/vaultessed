# Handoff — finance-dashboard (Vaultless)

อัปเดตล่าสุด: 2026-10-08 · สิ่งที่ทำไปแล้ว: [devlog/2026-10-08.md](devlog/2026-10-08.md) (รอบล่าสุด) และ [devlog/2026-10-07.md](devlog/2026-10-07.md) · audit ฉบับเต็ม: [audit-2026-10-06.md](audit-2026-10-06.md)

## สถานะตอนนี้

- **Production:** https://vaultessed.vercel.app (Vercel deploy อัตโนมัติเมื่อ push `master` ไปที่ remote `firstcommit`)
- **ฐานข้อมูล:** Supabase `pbgsukwzcnahgayedylw` รัน migration **001–025** แล้ว · **026 (`026_csv_import.sql`) ยังไม่รัน** ต้องรันก่อน push
- **Vercel functions:** region `sin1` ใน `vercel.json` (`0798a42`, มีผลหลัง deploy) · ก่อนหน้านี้อยู่ `iad1`
- **LINE:** webhook `https://vaultessed.vercel.app/api/line/webhook` · Rich Menu เดียวใน channel `richmenu-7b76ed82985f5a0cf05313da397ebf1e`
- **LINE reply:** ทุกข้อความเป็น Flex card (`2e9a085`) · `LineMessage` ไม่มี type `text` แล้ว ข้อความสั้น/error ใช้ `noticeMessage` ใน `src/lib/line/messages.ts`
- **CSP:** nonce ต่อ request ใน `src/proxy.ts` + `src/lib/csp.ts` · ทุกหน้าเป็น dynamic (`await connection()` ใน root layout) · เพิ่ม origin ใหม่ที่เบราว์เซอร์ต้องเรียก ต้องแก้ `buildCsp`
- **Tests (vitest 5):** web 419 ผ่าน · RLS 38/38 ก่อน merge CSV (เคส import ใหม่รันได้หลัง 026) · การ์ด LINE 44/44 · discord-bot 145 · typecheck/lint/build สะอาด
- **ยังไม่ push:** `0798a42` → `ba83ffc` (ดู [devlog รอบเย็น](devlog/2026-10-08.md))

## งานที่เหลือ (Claude ทำต่อได้)

- **หลังผู้ใช้รัน 026:** `RLS_TEST=1 npx vitest run src/lib/data/rls-isolation` (มีเคส `import_batches` / `import_expenses` ใหม่) และ `node .claude/skills/verify/helpers/drive-csv.mjs --import` (นำเข้า → นำเข้าซ้ำได้ 0 → ยกเลิก) · ยังไม่เคยรันทั้งสองอย่าง
- **หลัง push:** วัด region ใหม่ด้วย `curl -sI https://vaultessed.vercel.app/api/line/webhook` ต้องได้ `X-Vercel-Id: sin1::sin1::…` และวัดเวลาตอบเทียบกับ 370–510 ms เดิม
- **Import ต่อยอด (ถ้าต้องการ):** นำเข้ารายรับ (ตอนนี้แถวฝากถูกข้าม) · XLSX · ช่อง input ไฟล์ยังแสดงข้อความอังกฤษของเบราว์เซอร์ ("Choose File")
- **Helper ของ verify เปิด/ปิด Edge ซ้ำกันทุกไฟล์** — ย้ายไป module เดียวถ้าต้องแก้ teardown อีก

## รอผู้ใช้ทำเอง (Claude ทำแทนไม่ได้)

| # | งาน | ทำไม |
|---|---|---|
| 0 | `npm run db -- db push --dry-run` แล้ว `npm run db -- db push --yes` (รัน 026) **แล้วค่อย** `git push firstcommit master` | auto mode ไม่ให้ Claude รัน migration บน production · โค้ด import เรียกตาราง/RPC ใหม่ push ก่อนจะ error |
| 1 | Rotate `CRON_SECRET` บน Vercel | ค่าเคยหลุดใน git history (`fe1ecae`, `docs/testing-checklist.md`) |
| 2 | Supabase → Authentication → URL Configuration → Redirect URLs: เพิ่ม `https://vaultessed.vercel.app/auth/callback` | ไม่งั้นลิงก์ลืมรหัสผ่านในอีเมลพาไปหน้าแรกและตั้งรหัสใหม่ไม่ได้ · ถ้าจะให้คนนอกทีมใช้ได้ ต้องตั้ง custom SMTP (ค่าเริ่มต้นส่งได้เฉพาะสมาชิกทีม ~2 ฉบับ/ชม.) |
| 3 | Supabase access token ใหม่ (ตัวใน `.env.local` หมดราว **2026-10-14**) | ไม่มี token รัน migration ไม่ได้ · สิทธิ์: API Keys / API Key Secrets = Read, Migrations = Read-write, Database pooling config = Read (เพิ่ม Auth config = Read แล้ว Claude จะเช็ค Redirect URLs เองได้) |
| 4 | ตั้งค่าการเงินในบัญชีจริงที่ `/settings/finance` | มีแค่บัญชี verify ที่ตั้งไว้ การ์ด Safe to Spend จึงยังไม่ขึ้นในบัญชีจริง |
| 5 | ทดสอบบน production สิ่งที่ Claude ทดสอบเองไม่ได้ | ส่งสลิปจริง (จุด "กำลังพิมพ์" + การ์ดรอตรวจ) · ส่งสลิปเดิมซ้ำ ("สลิปนี้ส่งมาแล้ว") · `/bills` แล้วกด "✓ บันทึกจ่าย" (LINE ตอบการ์ด) · "ลืมรหัสผ่าน" ด้วยอีเมลตัวเอง · Rich Menu ใหม่ในแอป LINE · นำเข้า CSV จาก statement ธนาคารจริงของตัวเอง (หัวตารางของแต่ละธนาคารต่างกัน ที่ทดสอบไปเป็นไฟล์ที่สร้างเอง) |
| 6 | ตัดสินเรื่อง `verify-drive-extra.mjs` / `verify-reg-probe.mjs` / `img/` (13 MB) ที่ commit ใน `2b5bd81` | สองไฟล์ verify มีรหัสผ่านบัญชีทดสอบ · `img/` เพิ่มขนาด repo |
| 7 | (ถ้าต้องการ) ใส่ RLS test ใน CI | ผู้ใช้เลือกไม่ใส่ไว้ก่อน · ต้องเพิ่ม secret 3 ตัวใน GitHub |

## วิธีทำงานกับ repo นี้

| งาน | คำสั่ง / ที่อยู่ |
|---|---|
| ดูสถานะ migration | `npm run db -- migration list` |
| รัน migration ใหม่ | สร้าง `supabase/migrations/026_name.sql` → `npm run db -- db push --dry-run` → `npm run db -- db push --yes` |
| ลำดับ deploy | migration ที่ **เพิ่ม** คอลัมน์/ตาราง: รันก่อน push โค้ด · migration ที่ **ลบ** คอลัมน์: push โค้ด รอ deploy เสร็จ แล้วค่อยรัน · เขียนไว้หัวไฟล์ migration ทุกครั้ง |
| ตัวกันใน wrapper | `db reset` ถูกปฏิเสธเสมอ · `db push` ถูกปฏิเสธถ้า dry-run จะรัน 001/003–007 ซ้ำ |
| Deploy | `git push firstcommit master` (Claude Code บล็อก push ผู้ใช้ push เอง) |
| Rich Menu | เปลี่ยนภาพที่ `scripts/assets/richmenu/menu.webp` (+ `box` ของการ์ดใน script) → `node scripts/line-setup-richmenu.mjs --dry` ดูภาพ → `NEXT_PUBLIC_APP_URL="https://vaultessed.vercel.app" node scripts/line-setup-richmenu.mjs` · มีผลกับผู้ติดตามทุกคน ถามผู้ใช้ก่อน · ลบเมนูเก่าด้วย `DELETE /v2/bot/richmenu/{id}` |
| ทดสอบบนแอปจริง | skill `verify` · dev server พอร์ต 4000 (`preview_start` ชื่อ `finance-dashboard`) ใช้ **ฐานข้อมูล production** |
| บัญชีทดสอบ | `verify.bot@e2etest.local` สร้าง/ซ่อมด้วย `node .claude/skills/verify/helpers/ensure-user.mjs` |
| RLS test | `RLS_TEST=1 npx vitest run src/lib/data/rls-isolation` (สร้างผู้ใช้ทิ้ง 2 คนแล้วลบเอง) |
| ตรวจการ์ด LINE | `LINE_VALIDATE=1 npx vitest run src/lib/line/flex-validate` ส่งทุก builder ให้ `validate/reply` ของ LINE (ไม่ส่งถึงใคร ไม่กินโควตา) · เพิ่ม builder ใหม่ต้องเพิ่มเคสในไฟล์นี้ · ดูบนมือถือจริงด้วย push ไปบัญชีที่ผูกไว้ (กินโควตา ถามผู้ใช้ก่อน) |
| Drive helpers | `.claude/skills/verify/helpers/`: `drive.mjs` (เส้นทางหลัก), `drive-expenses-month`, `drive-account` (ลืมรหัส/ลบบัญชี/ยกเลิก LINE), `drive-bill-pay`, `drive-line-bill-pay` (postback เซ็นจริง), `drive-bill-schedules`, `drive-income-day --save`, `drive-a11y`, `drive-pages [baseUrl]` (ทุกหน้า + CSP + เวลาเปลี่ยนหน้า), `drive-csv [--import]` · ทุกตัวคืนค่าข้อมูลที่แตะเอง |
| Production build ในเครื่อง | `npm run build` แล้ว `preview_start` ชื่อ `finance-dashboard-prod` (`next start -p 4000`) · prefetch ทำงานเฉพาะ production build จึงต้องวัดความเร็วเปลี่ยนหน้าที่นี่ ไม่ใช่ `next dev` |

## Gotchas

- **`playwright-core` หลุดหลัง `npm i` ทุกครั้ง** (ติดตั้งแบบ `--no-save`) → `npm i --no-save playwright-core` ก่อนใช้ verify
- **headless Edge บน Windows แยกตัวจาก process ที่ spawn** → ต้อง kill PID ที่ listen พอร์ต CDP (helper ทำให้แล้ว) · ต้องรอ `networkidle` ก่อนกรอก login ไม่งั้น hydration ล้างช่องอีเมล
- **นาฬิกาเครื่องนี้กับฐานข้อมูลไม่ตรงกัน** → ใน script อย่ากรองด้วย `created_at >= เวลาเครื่อง` ให้เทียบ id ก่อน/หลังแทน (เคยทำให้ข้อมูลทดสอบค้าง)
- **ไฟล์ CRLF + ข้อความไทย:** แก้ด้วย script ต้อง normalize บรรทัด · ใน bash heredoc อย่าใส่ escape (`\n`, backslash) เคยกลายเป็นขึ้นบรรทัดจริงหรือหายไป · ใช้ Edit tool หรือเขียน script เป็นไฟล์
- **Postgres:** REVOKE ระดับคอลัมน์ไม่มีผลถ้า role ยังมี GRANT ระดับตาราง ตรวจด้วย `has_column_privilege`
- **webhook LINE ใช้ service role** → `auth.uid()` เป็น null ฟังก์ชัน SQL ที่ใช้ `auth.uid()` ใช้จาก LINE ไม่ได้ (เหตุผลของ `pay_recurring_bill_for_user`)
- **Supabase scoped token:** 403 "account does not have the necessary privileges" = token ไม่ครอบโปรเจกต์ · "Missing required permission(s): X" = ขาดสิทธิ์ X
- **เครื่องนี้ไม่มี IPv6:** Supabase CLI ต้องใช้ pooler
- **UPDATE `financial_settings` เปลี่ยน `updated_at` เสมอ** → ใช้ `balance_as_of` เป็นเวลาที่ระบุยอด
- **ฟอร์มตั้งค่าบนเว็บ render ด้วยข้อมูล mock ("แม็กซ์") ก่อน** แล้ว remount ด้วยข้อมูลจริง → script drive ต้องรอค่าจริงก่อนอ่าน
- **ข้อความเดียวกันขึ้นหลายที่ในหน้า** (เช่น "ยอดใช้ได้อย่างปลอดภัย") → locator ใน playwright ต้องจับแบบตรงตัว `hasText: /^…$/`
- **LINE validate endpoint ไม่จับทุกอย่าง:** box ที่ `contents` ว่างผ่านได้ · จับได้เฉพาะ property ผิด schema (เช่นสีที่ไม่ใช่ hex ได้ 400 พร้อม path) — ความถูกต้องของข้อความยังต้องพึ่ง unit test
- **ไม่มี esbuild ใน repo:** `scripts/line-flex-preview.mjs` บอกให้ bundle ด้วย esbuild แต่ `npx` จะขอติดตั้ง · วิธีที่ใช้ได้คือเขียน test ชั่วคราวใน `src/` แล้วรันผ่าน vitest (resolve alias `@/` ให้) แล้วลบทิ้ง
- **LINE loading animation:** `loadingSeconds` 5–60 (คูณ 5) ขึ้นเฉพาะตอนผู้ใช้เปิดแชท และ reply ลบเอง
- **ผู้ใช้มักรัน migration เองก่อน Claude สั่ง** → `db push` ตอบ "up to date" ให้เช็ค `migration list` + query คอลัมน์ยืนยันแทน
- **auto mode ของ Claude Code บล็อก `db push` ไปที่ production** (2026-10-08) → Claude เขียน migration + dry-run ได้ ผู้ใช้รันเอง · query อ่านอย่างเดียวผ่าน `npx supabase db query --db-url <pooler>` ยังใช้ได้ · ทดสอบ SQL ที่เขียนข้อมูลให้ห่อใน `do $$ … raise exception … $$` ให้ rollback เสมอ
- **`loading.tsx` ทำให้เปลี่ยนหน้าช้าอย่างน้อย 300 ms** (React ค้าง Suspense fallback) ถ้าหน้านั้นไม่ได้ prefetch เต็ม · ลิงก์ใหม่ที่ใช้บ่อยให้ใส่ `prefetch`
- **Prefetch ไม่ทำงานใน `next dev`** · วัดความเร็วเปลี่ยนหน้าบน production build เท่านั้น
