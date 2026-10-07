# Handoff — finance-dashboard (Vaultless)

อัปเดตล่าสุด: 2026-10-07 (รอบ 2) · push แล้วถึง `8b89b0e` (ดูหัวข้อ "รอบ 2") · บันทึกสิ่งที่ทำไปแล้ว: [devlog/2026-10-07.md](devlog/2026-10-07.md) · audit ฉบับเต็ม: [audit-2026-10-06.md](audit-2026-10-06.md)

## สถานะตอนนี้

- **Production:** https://vaultessed.vercel.app (Vercel deploy อัตโนมัติเมื่อ push `master` ไปที่ remote `firstcommit`)
- **ฐานข้อมูล:** Supabase `pbgsukwzcnahgayedylw` รัน migration 001–025 ครบแล้ว (local = remote)
- **LINE webhook:** `https://vaultessed.vercel.app/api/line/webhook`
- **Tests (vitest 5):** web 343 ผ่าน + RLS 38/38 ผ่านบนฐานข้อมูลจริง (`RLS_TEST=1`) · discord-bot 145 ผ่าน · typecheck/lint/build สะอาด
- **Supabase token ใน `.env.local`:** หมดอายุประมาณ **2026-10-14** (อายุ 7 วัน)

## วิธีทำงานกับ repo นี้

| งาน | คำสั่ง / ที่อยู่ |
|---|---|
| ดูสถานะ migration | `npm run db -- migration list` |
| รัน migration ใหม่ | สร้างไฟล์ `supabase/migrations/NNN_name.sql` → `npm run db -- db push --dry-run` → `npm run db -- db push --yes` |
| ตัวกันใน wrapper | `db reset` ถูกปฏิเสธเสมอ · `db push` ถูกปฏิเสธถ้า dry-run จะรัน 001/003–007 ซ้ำ |
| Deploy | `git push firstcommit master` (Claude Code บล็อก push ไว้ ผู้ใช้ push เอง) |
| ทดสอบบนแอปจริง | skill `verify` (`.claude/skills/verify/`) · dev server พอร์ต 4000 ใช้ฐานข้อมูล production |
| บัญชีทดสอบ | `verify.bot@e2etest.local` สร้าง/ซ่อมด้วย `node .claude/skills/verify/helpers/ensure-user.mjs` |
| ชื่อ migration ถัดไป | `026_…` |
| RLS isolation test | `RLS_TEST=1 npx vitest run src/lib/data/rls-isolation` (สร้างผู้ใช้ทิ้ง 2 คนแล้วลบเอง) |

**ข้อควรรู้**
- **`playwright-core` หลุด** หลัง `npm i` ทุกครั้ง เพราะติดตั้งแบบ `--no-save` → รัน `npm i --no-save playwright-core` ใหม่ก่อนใช้ skill verify
- **script drive ที่เขียนในรอบนี้** (`drive-safe-to-spend.mjs`, `drive-expense-total.mjs`, `drive-budget-threshold.mjs`, `drive-identity-fix.mjs`) อยู่ใน `.claude/skills/verify/evidence/` ซึ่ง gitignore ไว้ จึงมีแค่ในเครื่องนี้ ถ้าจะเก็บถาวรให้ย้ายไป `helpers/` · รอบ 2 ย้าย `drive-expenses-month.mjs` ไป `helpers/` แล้ว
- **Edge headless บน Windows แยกตัวจาก process ที่ spawn** ต้อง kill PID ที่ listen พอร์ต CDP (`drive.mjs` ทำให้แล้ว) และต้องรอ `networkidle` ก่อนกรอกฟอร์ม login ไม่งั้น hydration ล้างช่องอีเมล
- **ไฟล์ CRLF:** ไฟล์บางตัวใน `src/components` เป็น CRLF ถ้าแก้ด้วย script ต้อง normalize บรรทัดก่อนค้นหาข้อความ

## รอผู้ใช้ทำเอง (Claude ทำแทนไม่ได้)

| # | งาน | ทำไม |
|---|---|---|
| 1 | Rotate `CRON_SECRET` บน Vercel | ค่า secret เคยหลุดอยู่ใน git history (`fe1ecae`, `docs/testing-checklist.md`) |
| ~~2~~ | ✅ (2026-10-08 ภาพชุดน้องชูการ์ไกลเดอร์ `richmenu-7b76ed82985f5a0cf05313da397ebf1e` เป็นเมนูเดียวใน channel ลบเมนูเก่าแล้ว) อัปโหลด Rich Menu ชุดใหม่: `NEXT_PUBLIC_APP_URL="https://vaultessed.vercel.app" node scripts/line-setup-richmenu.mjs` | มีผลกับผู้ติดตาม OA ทุกคน ไม่รู้ว่าผู้ใช้รันไปแล้วหรือยัง |
| 3 | ตั้งค่าการเงินในบัญชีจริงที่ `/settings/finance` | ตอนนี้มีแค่บัญชี verify ที่ตั้งไว้ การ์ด Safe to Spend จึงยังไม่ขึ้นในบัญชีจริง |
| 4 | ทดสอบบน production: ส่งสลิปจริงเข้า LINE (เปิดแชทค้างไว้) | ควรเห็นจุด "กำลังพิมพ์" แล้วได้การ์ดรอตรวจสอบ ยังไม่เคยทดสอบหลัง deploy |
| 5 | Supabase token ใหม่เมื่อหมดอายุ | สิทธิ์ชุดเดิม: Project Settings / API Keys / API Key Secrets = Read, Migrations = Read-write, Database pooling config = Read · เลือกโปรเจกต์ vaultessed |
| 6 | ตัดสินใจเรื่อง `verify-drive-extra.mjs` / `verify-reg-probe.mjs` / `img/` (13 MB) ที่ commit ไปใน `2b5bd81` | สองไฟล์ verify มีรหัสผ่านบัญชีทดสอบ และ `img/` เพิ่มขนาด repo |

## รอบ 2 (2026-10-07) — ทำแล้ว รัน 018/019 และ push แล้ว

**ลำดับ deploy:** `npm run db -- db push --dry-run` → `npm run db -- db push --yes` (018, 019) → แล้วค่อย `git push firstcommit master` · ถ้า push โค้ดก่อน: `/link` ตอบ error ทุกครั้ง และรับสลิปใน LINE ไม่ได้ (คอลัมน์ `receipt_hash` ยังไม่มี)

| ข้อเดิม | ทำอะไร | commit |
|---|---|---|
| Security | `sanitizeNextPath` ปฏิเสธ backslash / tab / newline / `%5C` (ทดสอบในเบราว์เซอร์แล้ว: next ที่ขึ้นต้นด้วย `/\` ลงที่ `/`) | `01d11a8` |
| 15 | log `line_user_not_linked` ไม่มี LINE user id แล้ว | `a823835` |
| 14 | `/link` ผิดได้ 5 ครั้ง/15 นาทีต่อ LINE user (ตาราง `line_link_attempts`, migration 018) | `05759e5` |
| 13 | สลิปซ้ำ: เก็บ sha256 ของรูป (migration 019) · ส่งซ้ำตอน pending = ได้การ์ดเดิม "สลิปนี้ส่งมาแล้ว" · ยืนยันไปแล้ว = "บันทึกไปแล้ว" · ไม่เรียก OCR ซ้ำ · unique index กันสองรูปพร้อมกัน · ยกเลิกแล้วส่งใหม่ได้ | `f31fc43`, `da0f282` |
| P2 dead code | ลบทั้ง 8 ตัวตามรายการ · Discord callback/unlink ตอบ `not_configured` จริงเมื่อไม่มี service key (เดิมเป็น 500) | `693200a`, `5347a44` |
| P2 ฟอร์ม | ตัดช่อง "แหล่งที่มา" (ใหม่ = เว็บ, แก้ไข = คงเดิม) · ร้าน ≤100 หมายเหตุ ≤200 ทั้งฟอร์มและ validator กลาง · `aria-describedby` ให้ error | `bf5b918` |
| 1 | หน้ารายจ่ายโหลดทีละเดือน (ย้อน 11 เดือน) · กรอง "รอตรวจสอบ" = ทุกเดือน · แสดงทีละ 50 แถว + "แสดงเพิ่ม" (ยอดรวมยังครบทั้งเดือน) | `b013e9e` |
| 4 | job ตอนเช้าโหลด snapshot ครั้งเดียวต่อ user ต่อรอบ (cache ต่อ run) | `566e8b0` |
| 6 | Recent expenses = 5 รายการล่าสุดของเดือนที่เลือก ไม่รวมยกเลิก และอัปเดตทันทีหลังกดยืนยัน (ทดสอบในเบราว์เซอร์แล้ว) | `81c1f58` |
| 3 | snapshot อ่านย้อนหลังแค่ 12 เดือน (หรือถึงวัน `balance_as_of` ถ้าเก่ากว่า) + pending ทุกวันที่ · กราฟ cash flow จึงแสดงสูงสุด 12 เดือน | `706d45a` |
| 2 | RLS isolation test ต่อฐานข้อมูลจริง (opt-in) ผ่าน 36/36 · **ยังไม่ได้ใส่ใน CI** (ต้องเพิ่ม secret 3 ตัวใน GitHub ถ้าต้องการ) | `3bdcbd6` |
| verify skill | ปิด Edge ที่ค้างจริง, รอ hydration, `drive-expenses-month.mjs` | `e2b07db` |
| 12 | บิลรายสัปดาห์/รายปี (migration 024) · งวดที่ยังไม่บันทึกจ่ายขึ้น "เลยกำหนด N วัน" (ย้อนดูไม่เกิน 30 วัน และหลังวันสร้างบิล) บน /bills, Dashboard, LINE · ไม่หักบิลเลยกำหนดจาก Safe to Spend (อาจจ่ายนอกแอปและบันทึกเป็นรายจ่ายไปแล้ว) · ประวัติการจ่ายต่อบิล (`expenses.recurring_bill_id`, migration 025) · ทดสอบในเบราว์เซอร์แล้ว (`helpers/drive-bill-schedules.mjs`) | `9b75a38`, `326f561` |
| 11 | รอบรับเงิน "ทุกเดือน วันที่ X" (`financial_settings.income_day`, migration 023) เลื่อนงวดเอง ใช้วันสุดท้ายของเดือนแทนถ้าวันไม่มี และข้ามงวดที่บันทึกรายรับแล้ว · ยังเลือก "ระบุวันที่" ครั้งเดียวได้ · การ์ด Dashboard บอกวันที่ · ข้อจำกัด: เงินเดือนเข้าก่อนกำหนดและบันทึกก่อนวันจริงจะยังถูกนับซ้ำจนถึงวันนั้น · ทดสอบบันทึกจริงแล้ว (`helpers/drive-income-day.mjs --save`) | `877414b` |
| 10 | ปุ่ม "บันทึกจ่าย" บน /bills ของเว็บ และในการ์ด LINE `/bills` + push เตือนบิล (postback `bill:pay:<id>:<งวด>`) · logic การจ่ายย้ายไป `pay_recurring_bill_for_user` (migration 022, service_role เท่านั้น) `pay_recurring_bill` เดิมเป็นตัวห่อ · ทดสอบแล้ว: เว็บจ่ายได้, LINE postback จริงที่เซ็นแล้วจ่ายได้และกดซ้ำไม่ซ้ำ, RLS 38/38 | `d7ccf61` |
| 9 | ช่อง "เงินออมตามแผน" บน /settings/finance หักออกจาก Safe to Spend แบบเดียวกับเงินสำรอง · การ์ด Dashboard และ preview แสดงแถวนี้เมื่อ > 0 · ตัวอย่างใน audit ได้ ฿16,750 ตรงสเปก · migration 021 รันแล้ว · ทดสอบบันทึกจริงในเบราว์เซอร์แล้ว | `93a4714` |
| 8 | lockfile: sharp 0.35.5, source-map-js 1.2.2, MCP SDK 1.32.1 · vitest 3→5 + @types/node 22 (เว็บและบอท) · CI ใช้ Node 22 · บอท audit สะอาด · เว็บเหลือ high 9 รายการที่มาจาก advisory เดียวของ `braces` (ยังไม่มีเวอร์ชันแก้ มาทาง eslint-config-next/shadcn CLI ซึ่งเป็น dev tool) · next คงไว้ 16.3.6 | `6c19b75`, `0ca9033`, `cb9e1e7`, `f84a81e` |
| 7 | ยกเลิกผูก LINE บน /settings/integrations · ลืมรหัสผ่าน (`/forgot-password` → อีเมล → `/auth/callback` → `/reset-password`) · ลบบัญชีบน /settings (พิมพ์อีเมลยืนยัน, ลบข้อมูลทั้งหมดผ่าน cascade) · ทดสอบในเบราว์เซอร์ด้วยผู้ใช้ทิ้ง (`helpers/drive-account.mjs`) ยกเว้นการส่งอีเมลจริง · **ต้องเพิ่ม `https://vaultessed.vercel.app/auth/callback` ใน Supabase → Authentication → URL Configuration → Redirect URLs** และ SMTP ค่าเริ่มต้นของ Supabase ส่งได้เฉพาะอีเมลสมาชิกทีมโปรเจกต์ ~2 ฉบับ/ชม. | `a16e4c2`, `bf34c63`, `39f762d` |
| 5 | ตัด `starting_balance` และ `currency` ออกจากโค้ดและหน้า settings · กราฟ cash flow จบที่ยอดเงินโดยประมาณจริง (ทดสอบแล้ว: ฿9,769 ตรงกับ Safe to Spend) ถ้ายังไม่ตั้งค่าการเงินจะเป็น "กระแสเงินสดสะสมเดือนนี้" เริ่มจาก 0 · migration 020 drop 2 คอลัมน์แล้ว (หลัง deploy) | `1e28c59`, `2e7f37a` |

## งานที่เหลือ (เรียงตามความสำคัญที่แนะนำ)

ข้อที่ทำในรอบ 2 แล้วขีดฆ่าไว้ด้านล่าง

### P0 / P1

| # | งาน | ที่อยู่ในโค้ด | แนวทางที่แนะนำ |
|---|---|---|---|
| ~~1~~ | ✅ **หน้ารายจ่าย:** ไม่มี pagination, กรองตามเดือนไม่ได้, โหลดทุกรายการที่เคยบันทึก | `src/lib/data/expenses.ts:99`, `src/components/expenses/expenses-content.tsx`, `expense-filters.tsx` | เพิ่ม month filter แบบหน้ารายรับ (`income-filters.tsx`) + query ช่วงเดือนด้วย `.gte/.lt` + `range()` |
| ~~2~~ | ✅ (เหลือเรื่อง CI) **RLS isolation test:** ยังไม่มีอะไรพิสูจน์ว่าผู้ใช้ A แตะข้อมูลผู้ใช้ B ไม่ได้ (ข้อ 012 หลุดเพราะเหตุนี้) | ใหม่ | integration test ใช้บัญชี A/B จริง (`e2e.a.0928` / `e2e.b.0928`) ลอง select/update/delete ข้ามกัน + ตรวจสิทธิ์คอลัมน์ identity · ต้องตัดสินว่าจะรันใน CI ด้วย secret หรือไม่ |
| ~~3~~ | ✅ **Dashboard โหลดทั้งตาราง:** `loadFinanceSnapshot` select * ทุกแถวทุกครั้ง (ใช้กับ dashboard, LINE `/summary`, ทุก job) | `src/lib/data/dashboard-core.ts:107` | จำกัดช่วงเวลา ระวังว่า live balance ต้องใช้รายการหลัง `balance_as_of` และ `monthlySeries` ใช้หลายเดือน |
| ~~4~~ | ✅ **Job ตอนเช้า:** 4 job โหลด snapshot แยกกันต่อ user แบบ sequential ใต้ `maxDuration` 60s | `src/jobs/run-scheduled.ts:68` | โหลด snapshot ครั้งเดียวต่อ user แล้วส่งต่อให้ทุก job |
| ~~5~~ | ✅ **ยอดเงิน 3 แบบ / dead-end:** `profiles.starting_balance` ไม่มีใครอ่าน, `profiles.currency` ไม่มีผล, กราฟ cash flow เริ่มจาก 0 | `src/lib/data/profiles.ts:57`, `src/app/(app)/page.tsx:153`, `settings-content.tsx` | ตัด field ทิ้ง หรือให้ cash flow เริ่มจาก live balance |
| ~~6~~ | ✅ **Recent expenses บน Dashboard:** รวมทุกเดือนทุกสถานะ และ badge ค้างหลังกดยืนยัน | `src/lib/data/dashboard.ts:120`, `page.tsx` `applyLocalUpdate` | patch `recentExpenses` ด้วย หรือ reload |
| ~~7~~ | ✅ (ต้องเช็ค Redirect URLs) **Auth ที่ขาด:** reset password, ลบบัญชี, ยกเลิกผูก LINE | `src/components/auth/*`, `integrations-content.tsx` | ใช้ Supabase `resetPasswordForEmail` · unlink ผ่าน service role แบบ Discord |
| ~~8~~ | ✅ **Dependency:** `sharp` 0.35.4 (high) มากับ `next` · dev: vitest/tinypool (critical) | `package.json` | อัปเกรด `next` และ `vitest` แล้วรัน test + build |

### Safe to Spend (ต่อจากรอบนี้)

| # | งาน | หมายเหตุ |
|---|---|---|
| ~~9~~ | ✅ ช่อง **เงินออมตามแผน** (planned savings) | สูตรใน audit มี แต่ยังไม่ได้ทำ · ต้องเพิ่มคอลัมน์ใน `financial_settings` + หักใน `calculateSafeToSpend` |
| ~~10~~ | ✅ ปุ่ม **บันทึกจ่าย** ในหน้าบิลประจำ และใน LINE | RPC `pay_recurring_bill` / `payRecurringBill()` พร้อมใช้แล้ว |
| ~~11~~ | ✅ วันรับเงินถัดไป **ไม่เลื่อนเอง** ผ่านแล้วต้องแก้มือ | ทางเลือก: รอบรับเงิน (รายเดือน + วันที่) แทนวันที่ตายตัว |
| ~~12~~ | ✅ บิล: overdue, ความถี่อื่น (สัปดาห์/ปี), ประวัติการจ่าย | ประวัติดูได้บางส่วนจาก expense ที่ note ขึ้นต้น "จ่ายบิลประจำ งวด" |

### LINE

| # | งาน | หมายเหตุ |
|---|---|---|
| ~~13~~ | ✅ **กันสลิปซ้ำ:** ผู้ใช้ส่งรูปเดิมซ้ำแล้วได้ pending 2 รายการ | เก็บ hash ของ bytes (ไม่เก็บรูป) แล้วเทียบกับ pending ล่าสุดของ user |
| ~~14~~ | ✅ `/link` ไม่จำกัดจำนวนครั้งที่ลอง | นับครั้งต่อ LINE user ใน DB |
| ~~15~~ | ✅ log `line_user_not_linked` มี LINE user id | `src/services/line-finance-adapter.ts:140` · hash หรือตัดทิ้ง |

### P2 / ความสะอาดของโค้ด

- ✅ **Dead code:** `getExpenseSummary`, `getMonthlyIncomeTotal`, `isProfileError`, `requireSupabaseBrowserClient`, `isServiceRoleConfigured`, `DISCORD_OAUTH_NOT_CONFIGURED_MESSAGE`, `listLinkedLineAccounts` (เหลือแค่ใน test), `buildMenuPostbackData` (ใช้แค่ใน test) · และ Discord callback `if (!service)` ที่ไม่มีวันเป็นจริง
- ✅ **ฟอร์มรายจ่ายบนเว็บ:** ให้เลือก `source` เองได้ (ควรตั้งเป็น `web` เสมอ) · ไม่จำกัดความยาว merchant/note แต่ฝั่งแชทจำกัด
- **Security:** ✅ `sanitizeNextPath` ปล่อย `/\evil.com` ผ่าน (`src/lib/auth.ts:37`) · ไม่มี CSP
- ✅ **Accessibility:** skip link · ปุ่มบนจอสัมผัส ≥44px (switch 56×46) · error ทุกฟอร์มผูก `aria-describedby` · muted text 4.75:1 · ลิงก์มี focus outline 2px · ตรวจด้วย `helpers/drive-a11y.mjs` (`5d0e941`) · ยังไม่ได้ทำ: ทำให้ screen reader อ่านสัญลักษณ์ "−฿" ได้ชัด
- **Import/Export CSV:** ยังไม่มีเลย มี MVP ที่แนะนำไว้ใน audit Area 10
- ✅ **`docs/known-issues.md` ล้าสมัย:** แถว #1 (cloudflared, deploy แล้ว), #9 (ผูก LINE ด้วย pairing code แล้ว), #8/#11 ควรอัปเดต

## Gotchas ที่เจอในรอบนี้

- **Postgres:** REVOKE ระดับคอลัมน์ไม่มีผลถ้า role ยังมี GRANT ระดับตาราง ตรวจด้วย `has_column_privilege` ทุกครั้ง
- **Supabase scoped token:** ได้ 403 "account does not have the necessary privileges" = token ไม่ครอบโปรเจกต์ · ได้ "Missing required permission(s): X" = ขาดสิทธิ์ X
- **เครื่องนี้ไม่มี IPv6:** CLI ต้องใช้ pooler (link จะสร้าง `supabase/.temp/pooler-url` ถ้า token มีสิทธิ์ pooling config)
- **การ UPDATE แถวใน `financial_settings` จะเปลี่ยน `updated_at`** (trigger moddatetime) อย่าใช้ `updated_at` แทนเวลาที่ผู้ใช้ระบุยอดอีก ให้ใช้ `balance_as_of`
- **ฟอร์มตั้งค่าบนเว็บ render ด้วยข้อมูล mock ("แม็กซ์") ก่อน** แล้วค่อย remount ด้วยข้อมูลจริง script drive ต้องรอค่าจริงก่อนอ่าน
- **LINE loading animation:** `loadingSeconds` 5–60 (ใช้ค่าคูณ 5) ขึ้นเฉพาะตอนผู้ใช้เปิดแชทอยู่ และ reply จะลบทิ้งเอง
- **`npm i <pkg>` จะลบแพ็กเกจที่ติดตั้งแบบ `--no-save`**
