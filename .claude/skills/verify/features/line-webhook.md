# LINE webhook — รับข้อความ/สลิปเข้าระบบ

## Sub-features

- POST /api/line/webhook: ตรวจ HMAC signature (ผิด = 401)
- ตอบ 200 ก่อน แล้วประมวลผลใน after() (OCR ช้า)
- dedup ตาม webhookEventId (DB: webhook_event_log — migration 013)
- ข้อความ "อาหาร 120" → สร้าง expense (line_text/confirmed)
- postback ยืนยัน/ยกเลิก pending จากสลิป
- **/link <รหัส 6 หลัก>** — เชื่อมบัญชี self-service (คู่กับปุ่ม
  "รับรหัสเชื่อมต่อ LINE" บน /settings/integrations · ตาราง
  line_link_codes — migration 014 · รหัสอายุ 10 นาที ใช้ครั้งเดียว)
- **group gate** — เหตุการณ์จาก group/room ถูกทิ้งเงียบ ๆ (ตอบใน
  กลุ่ม = แพร่ข้อมูลเงินของผู้ใช้ จึงรองรับแชทส่วนตัว 1:1 เท่านั้น)

## How to get to it (user POV)

ผู้ใช้ทักแชท LINE OA แล้วข้อความกลายเป็นรายการในแดชบอร์ด

## Driving it with the harness

สร้าง signed request จริง (ไม่ต้องมีบัญชี LINE จริง — เหมาะกับ local):

```bash
cd <repo>
cat > "$TEMP/line-event.json" <<'EOF'
{"events":[{"type":"message","replyToken":"dummy","webhookEventId":"verify-<unique-per-run>","timestamp":1759400000000,"source":{"type":"user","userId":"Uverify0001"},"message":{"id":"m1","type":"text","text":"อาหาร 120"}}]}
EOF
SECRET=$(grep '^LINE_CHANNEL_SECRET=' .env.local | cut -d= -f2-)
SIG=$(node -e "const c=require('crypto');const b=require('fs').readFileSync(process.argv[1]);console.log(c.createHmac('sha256',process.argv[2]).update(b).digest('base64'))" "$TEMP/line-event.json" "$SECRET")
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:4000/api/line/webhook \
  -H "Content-Type: application/json" -H "x-line-signature: $SIG" \
  --data-binary @"$TEMP/line-event.json"
# คาดหวัง: 200 (ประมวลผลต่อใน after() — ดู row ใหม่ในตาราง expenses ฝั่งซ้าย "line")
# signature ผิด: ลบ header หรือแก้ SIG 1 ตัว → คาดหวัง 401
```

## การ์ดตอบกลับ (Flex) ผ่าน schema ของ LINE จริงไหม

ทุกข้อความตอบกลับเป็น Flex card (ไม่มี plain text แล้ว — `LineMessage` ไม่มี type `text`)
แก้การ์ดแล้วรัน `LINE_VALIDATE=1 npx vitest run src/lib/line/flex-validate`
ส่งทุก builder ไปที่ `POST /v2/bot/message/validate/reply` ของ LINE: ไม่ส่งถึงใคร ไม่กินโควตา
schema ผิด (เช่นสีไม่ใช่ hex) ได้ 400 พร้อม path ของ property ที่ผิด

## Gotchas

- **curl บน Windows git-bash แปลงไทยใน -d เป็น ???** — ต้องส่ง payload
  ผ่านไฟล์ UTF-8 ด้วย `--data-binary @file` เสมอ
- signature คำนวณจากไบต์ดิบของ body — ห้ามส่งข้อความไทยผ่าน -d
- ถ้า migration 013 ยังไม่ได้รัน dedup จะ fail-open (log event_claim_failed)
  แต่ยังประมวลผลได้ปกติ
- webhook จริงบน production = https://vaultessed.vercel.app/api/line/webhook
  (ตั้งผ่าน LINE API แล้ว ไม่ใช้ cloudflared อีก)

## ปุ่มบันทึกจ่ายบิล (postback)

`node .claude/skills/verify/helpers/drive-line-bill-pay.mjs` ผูก LINE id ปลอมให้บัญชี verify ชั่วคราว
ยิง postback `bill:pay:<billId>:<due>` ที่เซ็นแล้วเข้า dev server สองครั้ง
แล้วตรวจในฐานข้อมูล: ครั้งแรกได้รายจ่าย `line_text` หนึ่งรายการ ครั้งที่สองไม่บันทึกซ้ำ
(การตอบกลับไป LINE ล้มเพราะ reply token ปลอม เป็นเรื่องปกติ) คืนค่าทุกอย่างตอนจบ
ฝั่งเว็บ `/bills`: `node .claude/skills/verify/helpers/drive-bill-pay.mjs`
· เทียบด้วย id ของรายจ่าย ไม่ใช่เวลา เพราะนาฬิกาเครื่องนี้กับฐานข้อมูลไม่ตรงกัน
