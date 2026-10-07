# Handoff — finance-dashboard (Vaultless)

อัปเดตล่าสุด: 2026-10-08 · สิ่งที่ทำไปแล้ว: [devlog/2026-10-08.md](devlog/2026-10-08.md) (รอบล่าสุด) และ [devlog/2026-10-07.md](devlog/2026-10-07.md) · audit ฉบับเต็ม: [audit-2026-10-06.md](audit-2026-10-06.md)

## สถานะตอนนี้

- **Production:** https://vaultessed.vercel.app (Vercel deploy อัตโนมัติเมื่อ push `master` ไปที่ remote `firstcommit`)
- **ฐานข้อมูล:** Supabase `pbgsukwzcnahgayedylw` รัน migration **001–025** ครบ (local = remote) · ถัดไปคือ `026_…`
- **LINE:** webhook `https://vaultessed.vercel.app/api/line/webhook` · Rich Menu เดียวใน channel `richmenu-7b76ed82985f5a0cf05313da397ebf1e`
- **LINE reply:** ทุกข้อความเป็น Flex card (`2e9a085`) · `LineMessage` ไม่มี type `text` แล้ว ข้อความสั้น/error ใช้ `noticeMessage` ใน `src/lib/line/messages.ts`
- **Tests (vitest 5):** web 375 ผ่าน · RLS 38/38 บนฐานข้อมูลจริง (`RLS_TEST=1`) · การ์ด LINE 44/44 ผ่าน validate ของ LINE (`LINE_VALIDATE=1`) · discord-bot 145 ผ่าน · typecheck/lint สะอาด
- **ยังไม่ push:** `2e9a085` (การ์ด LINE, เป็นโค้ด — push แล้ว Vercel deploy) + commit เอกสาร

## งานที่เหลือ (Claude ทำต่อได้)

เรียงตามที่แนะนำ ทุกข้อต่อยอดโค้ดเดิมได้โดยไม่ต้องรอผู้ใช้ตัดสินใจก่อน

### 1. CSP (Content-Security-Policy) — เล็ก

- ตอนนี้ไม่มี CSP · security headers อื่นอยู่ใน `next.config.ts` (`headers()`)
- ต้องอนุญาต: Supabase (`https://pbgsukwzcnahgayedylw.supabase.co` ทั้ง `connect-src` และ `wss://` สำหรับ realtime ถ้ามี), ไฟล์ของ Next.js เอง
- Next.js ใช้ inline script ตอน hydrate → ต้องใช้ nonce ผ่าน `src/proxy.ts` (middleware ของ Next 16 ในโปรเจกต์นี้) หรือเริ่มจาก `Content-Security-Policy-Report-Only` ก่อน · อ่าน `node_modules/next/dist/docs/` เรื่อง CSP ก่อนลงมือ (AGENTS.md บังคับ)
- recharts / base-ui ใช้ inline style → `style-src` ต้องมี `'unsafe-inline'` หรือ nonce
- ตรวจ: ขับทุกหน้าด้วย helper ใน `.claude/skills/verify/helpers/` แล้วดูว่าไม่มี console error เรื่อง CSP

### 2. Import / Export CSV — ใหญ่ (มี MVP ใน audit Area 10)

- **Export ก่อน** (เร็ว ไม่มีความเสี่ยง): ปุ่มบน `/expenses` และ `/incomes` ส่งออกเดือนที่เลือก ใช้ `getExpenses(scope)` เดิม + `Blob` ฝั่ง client · ใส่ BOM (U+FEFF) ให้ Excel อ่านภาษาไทยถูก
- **Import:** parse ในเบราว์เซอร์ (ไฟล์ไม่ขึ้น server) → หน้า preview + map คอลัมน์ (date / description / amount หรือ debit/credit) → แก้หมวดรายแถว
- **ต้องกันนับซ้ำก่อนเปิดใช้:** เทียบกับ `expenses` เดิมด้วยยอดเท่ากันและวันที่ห่าง ±1 วัน (รายการที่บันทึกทาง LINE) + คอลัมน์ `import_hash` unique ต่อ user
- Migration: เพิ่ม `import_csv` ใน CHECK ของ `expenses.source` (และ `ExpenseSource` / `VALID_SOURCES` ใน `src/lib/data/expenses-core.ts`), ตาราง `import_batches` (metadata เท่านั้น), RPC insert ทั้งชุดใน transaction เดียว, undo = ลบตาม `batch_id`

### 3. งานเล็กที่ค้าง

- **Screen reader อ่าน "−฿" ไม่ชัด** (audit Area 9 PARTIAL) — เช่น `aria-label` "ลบ 120 บาท" ที่ตัวเลขเงินในตาราง/การ์ด หรือ `<span class="sr-only">`
- **เงินเดือนเข้าก่อนกำหนด** — ถ้าบันทึกรายรับก่อนวันรับเงินจริง Safe to Spend ยังนับรายรับที่คาดไว้ซ้ำจนถึงวันนั้น (ทั้งโหมดรายเดือนและระบุวันที่) · ทางเลือก: นับว่าได้รับแล้วถ้ามีรายรับ ≥ 50% ของยอดคาดหวังภายใน 7 วันก่อนวันรับเงิน (`nextPaydayISO` ใน `src/lib/finance-calc.ts` + `src/lib/finance/safe-to-spend.ts`) · วิธีที่ง่ายกว่านี้ทำให้รายรับเล็ก ๆ ตัดเงินเดือนทิ้งทั้งก้อน
- **SQL backfill ประวัติการจ่าย (migration 025)** ยังไม่เคยเจอข้อมูลจริง (ตอนรันไม่มีรายจ่ายจ่ายบิลเก่าเลย) — ทดสอบด้วยแถวปลอมแล้วรัน `update` เดียวกันถ้าต้องการความมั่นใจ
- **บัญชี verify มีข้อมูลรก:** บิลซ้ำ (ค่าเช่าบ้าน ×2, ค่ามือถือ ×2, verify bill ×3) และรายจ่าย "verify drive" สะสมจาก `drive.mjs` · แก้ให้ `ensure-user.mjs` ไม่ seed ซ้ำ และให้ `drive.mjs` ลบรายจ่ายที่สร้างตอนจบ

## รอผู้ใช้ทำเอง (Claude ทำแทนไม่ได้)

| # | งาน | ทำไม |
|---|---|---|
| 1 | Rotate `CRON_SECRET` บน Vercel | ค่าเคยหลุดใน git history (`fe1ecae`, `docs/testing-checklist.md`) |
| 2 | Supabase → Authentication → URL Configuration → Redirect URLs: เพิ่ม `https://vaultessed.vercel.app/auth/callback` | ไม่งั้นลิงก์ลืมรหัสผ่านในอีเมลพาไปหน้าแรกและตั้งรหัสใหม่ไม่ได้ · ถ้าจะให้คนนอกทีมใช้ได้ ต้องตั้ง custom SMTP (ค่าเริ่มต้นส่งได้เฉพาะสมาชิกทีม ~2 ฉบับ/ชม.) |
| 3 | Supabase access token ใหม่ (ตัวใน `.env.local` หมดราว **2026-10-14**) | ไม่มี token รัน migration ไม่ได้ · สิทธิ์: API Keys / API Key Secrets = Read, Migrations = Read-write, Database pooling config = Read (เพิ่ม Auth config = Read แล้ว Claude จะเช็ค Redirect URLs เองได้) |
| 4 | ตั้งค่าการเงินในบัญชีจริงที่ `/settings/finance` | มีแค่บัญชี verify ที่ตั้งไว้ การ์ด Safe to Spend จึงยังไม่ขึ้นในบัญชีจริง |
| 5 | ทดสอบบน production สิ่งที่ Claude ทดสอบเองไม่ได้ | ส่งสลิปจริง (จุด "กำลังพิมพ์" + การ์ดรอตรวจ) · ส่งสลิปเดิมซ้ำ ("สลิปนี้ส่งมาแล้ว") · `/bills` แล้วกด "✓ บันทึกจ่าย" (LINE ตอบการ์ด) · "ลืมรหัสผ่าน" ด้วยอีเมลตัวเอง · Rich Menu ใหม่ในแอป LINE |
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
| Drive helpers | `.claude/skills/verify/helpers/`: `drive.mjs` (เส้นทางหลัก), `drive-expenses-month`, `drive-account` (ลืมรหัส/ลบบัญชี/ยกเลิก LINE), `drive-bill-pay`, `drive-line-bill-pay` (postback เซ็นจริง), `drive-bill-schedules`, `drive-income-day --save`, `drive-a11y` · ทุกตัวคืนค่าข้อมูลที่แตะเอง |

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
