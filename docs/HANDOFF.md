# Handoff — finance-dashboard (Vaultless)

อัปเดตล่าสุด: 2026-10-07 · commit ล่าสุด `f693ec2` (push ขึ้น GitHub แล้ว) · บันทึกสิ่งที่ทำไปแล้ว: [devlog/2026-10-07.md](devlog/2026-10-07.md) · audit ฉบับเต็ม: [audit-2026-10-06.md](audit-2026-10-06.md)

## สถานะตอนนี้

- **Production:** https://vaultessed.vercel.app (Vercel deploy อัตโนมัติเมื่อ push `master` ไปที่ remote `firstcommit`)
- **ฐานข้อมูล:** Supabase `pbgsukwzcnahgayedylw` รัน migration 001–017 ครบแล้ว และ Supabase CLI ติดตามประวัติอยู่ (local = remote)
- **LINE webhook:** `https://vaultessed.vercel.app/api/line/webhook`
- **Tests:** web 304 ผ่าน · discord-bot 145 ผ่าน · typecheck/lint สะอาด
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
| ชื่อ migration ถัดไป | `018_…` |

**ข้อควรรู้**
- **`playwright-core` หลุด** หลัง `npm i` ทุกครั้ง เพราะติดตั้งแบบ `--no-save` → รัน `npm i --no-save playwright-core` ใหม่ก่อนใช้ skill verify
- **script drive ที่เขียนในรอบนี้** (`drive-safe-to-spend.mjs`, `drive-expense-total.mjs`, `drive-budget-threshold.mjs`, `drive-identity-fix.mjs`) อยู่ใน `.claude/skills/verify/evidence/` ซึ่ง gitignore ไว้ จึงมีแค่ในเครื่องนี้ ถ้าจะเก็บถาวรให้ย้ายไป `helpers/`
- **ไฟล์ CRLF:** ไฟล์บางตัวใน `src/components` เป็น CRLF ถ้าแก้ด้วย script ต้อง normalize บรรทัดก่อนค้นหาข้อความ

## รอผู้ใช้ทำเอง (Claude ทำแทนไม่ได้)

| # | งาน | ทำไม |
|---|---|---|
| 1 | Rotate `CRON_SECRET` บน Vercel | ค่า secret เคยหลุดอยู่ใน git history (`fe1ecae`, `docs/testing-checklist.md`) |
| 2 | อัปโหลด Rich Menu ชุดใหม่: `NEXT_PUBLIC_APP_URL="https://vaultessed.vercel.app" node scripts/line-setup-richmenu.mjs` | มีผลกับผู้ติดตาม OA ทุกคน ไม่รู้ว่าผู้ใช้รันไปแล้วหรือยัง |
| 3 | ตั้งค่าการเงินในบัญชีจริงที่ `/settings/finance` | ตอนนี้มีแค่บัญชี verify ที่ตั้งไว้ การ์ด Safe to Spend จึงยังไม่ขึ้นในบัญชีจริง |
| 4 | ทดสอบบน production: ส่งสลิปจริงเข้า LINE (เปิดแชทค้างไว้) | ควรเห็นจุด "กำลังพิมพ์" แล้วได้การ์ดรอตรวจสอบ ยังไม่เคยทดสอบหลัง deploy |
| 5 | Supabase token ใหม่เมื่อหมดอายุ | สิทธิ์ชุดเดิม: Project Settings / API Keys / API Key Secrets = Read, Migrations = Read-write, Database pooling config = Read · เลือกโปรเจกต์ vaultessed |
| 6 | ตัดสินใจเรื่อง `verify-drive-extra.mjs` / `verify-reg-probe.mjs` / `img/` (13 MB) ที่ commit ไปใน `2b5bd81` | สองไฟล์ verify มีรหัสผ่านบัญชีทดสอบ และ `img/` เพิ่มขนาด repo |

## งานที่เหลือ (เรียงตามความสำคัญที่แนะนำ)

### P0 / P1

| # | งาน | ที่อยู่ในโค้ด | แนวทางที่แนะนำ |
|---|---|---|---|
| 1 | **หน้ารายจ่าย:** ไม่มี pagination, กรองตามเดือนไม่ได้, โหลดทุกรายการที่เคยบันทึก | `src/lib/data/expenses.ts:99`, `src/components/expenses/expenses-content.tsx`, `expense-filters.tsx` | เพิ่ม month filter แบบหน้ารายรับ (`income-filters.tsx`) + query ช่วงเดือนด้วย `.gte/.lt` + `range()` |
| 2 | **RLS isolation test:** ยังไม่มีอะไรพิสูจน์ว่าผู้ใช้ A แตะข้อมูลผู้ใช้ B ไม่ได้ (ข้อ 012 หลุดเพราะเหตุนี้) | ใหม่ | integration test ใช้บัญชี A/B จริง (`e2e.a.0928` / `e2e.b.0928`) ลอง select/update/delete ข้ามกัน + ตรวจสิทธิ์คอลัมน์ identity · ต้องตัดสินว่าจะรันใน CI ด้วย secret หรือไม่ |
| 3 | **Dashboard โหลดทั้งตาราง:** `loadFinanceSnapshot` select * ทุกแถวทุกครั้ง (ใช้กับ dashboard, LINE `/summary`, ทุก job) | `src/lib/data/dashboard-core.ts:107` | จำกัดช่วงเวลา ระวังว่า live balance ต้องใช้รายการหลัง `balance_as_of` และ `monthlySeries` ใช้หลายเดือน |
| 4 | **Job ตอนเช้า:** 4 job โหลด snapshot แยกกันต่อ user แบบ sequential ใต้ `maxDuration` 60s | `src/jobs/run-scheduled.ts:68` | โหลด snapshot ครั้งเดียวต่อ user แล้วส่งต่อให้ทุก job |
| 5 | **ยอดเงิน 3 แบบ / dead-end:** `profiles.starting_balance` ไม่มีใครอ่าน, `profiles.currency` ไม่มีผล, กราฟ cash flow เริ่มจาก 0 | `src/lib/data/profiles.ts:57`, `src/app/(app)/page.tsx:153`, `settings-content.tsx` | ตัด field ทิ้ง หรือให้ cash flow เริ่มจาก live balance |
| 6 | **Recent expenses บน Dashboard:** รวมทุกเดือนทุกสถานะ และ badge ค้างหลังกดยืนยัน | `src/lib/data/dashboard.ts:120`, `page.tsx` `applyLocalUpdate` | patch `recentExpenses` ด้วย หรือ reload |
| 7 | **Auth ที่ขาด:** reset password, ลบบัญชี, ยกเลิกผูก LINE | `src/components/auth/*`, `integrations-content.tsx` | ใช้ Supabase `resetPasswordForEmail` · unlink ผ่าน service role แบบ Discord |
| 8 | **Dependency:** `sharp` 0.35.4 (high) มากับ `next` · dev: vitest/tinypool (critical) | `package.json` | อัปเกรด `next` และ `vitest` แล้วรัน test + build |

### Safe to Spend (ต่อจากรอบนี้)

| # | งาน | หมายเหตุ |
|---|---|---|
| 9 | ช่อง **เงินออมตามแผน** (planned savings) | สูตรใน audit มี แต่ยังไม่ได้ทำ · ต้องเพิ่มคอลัมน์ใน `financial_settings` + หักใน `calculateSafeToSpend` |
| 10 | ปุ่ม **บันทึกจ่าย** ในหน้าบิลประจำ และใน LINE | RPC `pay_recurring_bill` / `payRecurringBill()` พร้อมใช้แล้ว |
| 11 | วันรับเงินถัดไป **ไม่เลื่อนเอง** ผ่านแล้วต้องแก้มือ | ทางเลือก: รอบรับเงิน (รายเดือน + วันที่) แทนวันที่ตายตัว |
| 12 | บิล: overdue, ความถี่อื่น (สัปดาห์/ปี), ประวัติการจ่าย | ประวัติดูได้บางส่วนจาก expense ที่ note ขึ้นต้น "จ่ายบิลประจำ งวด" |

### LINE

| # | งาน | หมายเหตุ |
|---|---|---|
| 13 | **กันสลิปซ้ำ:** ผู้ใช้ส่งรูปเดิมซ้ำแล้วได้ pending 2 รายการ | เก็บ hash ของ bytes (ไม่เก็บรูป) แล้วเทียบกับ pending ล่าสุดของ user |
| 14 | `/link` ไม่จำกัดจำนวนครั้งที่ลอง | นับครั้งต่อ LINE user ใน DB |
| 15 | log `line_user_not_linked` มี LINE user id | `src/services/line-finance-adapter.ts:140` · hash หรือตัดทิ้ง |

### P2 / ความสะอาดของโค้ด

- **Dead code:** `getExpenseSummary`, `getMonthlyIncomeTotal`, `isProfileError`, `requireSupabaseBrowserClient`, `isServiceRoleConfigured`, `DISCORD_OAUTH_NOT_CONFIGURED_MESSAGE`, `listLinkedLineAccounts` (เหลือแค่ใน test), `buildMenuPostbackData` (ใช้แค่ใน test) · และ Discord callback `if (!service)` ที่ไม่มีวันเป็นจริง
- **ฟอร์มรายจ่ายบนเว็บ:** ให้เลือก `source` เองได้ (ควรตั้งเป็น `web` เสมอ) · ไม่จำกัดความยาว merchant/note แต่ฝั่งแชทจำกัด
- **Security:** `sanitizeNextPath` ปล่อย `/\evil.com` ผ่าน (`src/lib/auth.ts:37`) · ไม่มี CSP
- **Accessibility:** ปุ่มไอคอน 32px (ควร ≥44px) · error ในฟอร์มไม่ผูก `aria-describedby` · ไม่มี skip link · muted text บน `bg-muted` contrast 4.34
- **Import/Export CSV:** ยังไม่มีเลย มี MVP ที่แนะนำไว้ใน audit Area 10
- **`docs/known-issues.md` ล้าสมัย:** แถว #1 (cloudflared, deploy แล้ว), #9 (ผูก LINE ด้วย pairing code แล้ว), #8/#11 ควรอัปเดต

## Gotchas ที่เจอในรอบนี้

- **Postgres:** REVOKE ระดับคอลัมน์ไม่มีผลถ้า role ยังมี GRANT ระดับตาราง ตรวจด้วย `has_column_privilege` ทุกครั้ง
- **Supabase scoped token:** ได้ 403 "account does not have the necessary privileges" = token ไม่ครอบโปรเจกต์ · ได้ "Missing required permission(s): X" = ขาดสิทธิ์ X
- **เครื่องนี้ไม่มี IPv6:** CLI ต้องใช้ pooler (link จะสร้าง `supabase/.temp/pooler-url` ถ้า token มีสิทธิ์ pooling config)
- **การ UPDATE แถวใน `financial_settings` จะเปลี่ยน `updated_at`** (trigger moddatetime) อย่าใช้ `updated_at` แทนเวลาที่ผู้ใช้ระบุยอดอีก ให้ใช้ `balance_as_of`
- **ฟอร์มตั้งค่าบนเว็บ render ด้วยข้อมูล mock ("แม็กซ์") ก่อน** แล้วค่อย remount ด้วยข้อมูลจริง script drive ต้องรอค่าจริงก่อนอ่าน
- **LINE loading animation:** `loadingSeconds` 5–60 (ใช้ค่าคูณ 5) ขึ้นเฉพาะตอนผู้ใช้เปิดแชทอยู่ และ reply จะลบทิ้งเอง
- **`npm i <pkg>` จะลบแพ็กเกจที่ติดตั้งแบบ `--no-save`**
