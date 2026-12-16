# คำขอถึง Workspace (`@pongpakbn/ui`): scrollbar ของ Dialog

ผู้ขอ: vaultessed · เวอร์ชันที่ตรวจ: `@pongpakbn/ui` 0.22.0 · ความสำคัญ: **P3**
(เอกสารฉบับก่อนหน้าขอ `ModalBody` ซึ่ง **มีอยู่แล้วใน 0.22.0** ตรวจผิดเพราะดูจากเวอร์ชัน 0.18 ที่ติดตั้งค้างไว้ ขออภัย)

## สิ่งที่ DS มีแล้ว และ vaultessed ใช้อยู่

- `ModalBody`: เลื่อนเฉพาะเนื้อหา เผื่อที่ให้ focus ring (`-m-inset-xs p-inset-xs`)
- `ModalContent` รับ `dirty` / `onDiscard`, `size`; `Drawer` รับ `size`
- สไตล์ scrollbar บางสำหรับ `role="dialog"` (ส่วน "Thin scrollbars" ใน `styles.css`)

## ที่ยังขาด

### 1. สีของ thumb ในธีมมืดมองไม่เห็น (บั๊ก)
thumb ใช้ `--wds-color-border-default` ซึ่งในธีมมืดคือ `#27272a` เท่ากับพื้นของ dialog
แถบจึงโปร่งจนกว่าจะ hover ตอนนี้ vaultessed override ด้วย `--wds-color-disabled-border` (`#3f3f46`)
ซึ่งชื่อ token ไม่ตรงความหมาย
- **ข้อเสนอ:** token เฉพาะ เช่น `--wds-scrollbar-thumb` ที่ในธีมมืดต้องต่างจาก `--wds-dialog-surface` ชัดพอเห็นได้
- **ตรวจได้:** เปิด dialog ที่เลื่อนได้ในธีมมืด ไม่ hover แล้วเห็นแถบ

### 2. Scrollbar อยู่ในพื้นที่ padding ของ dialog ไม่ชิดขอบ
`ModalBody` อยู่ในกรอบ padding ของ `ModalContent` แถบเลยลอยห่างจากขอบขวา และอยู่ใกล้ปุ่มปิด
vaultessed แก้ด้วย margin ลบ + padding ชดเชย โดยอ้างอิง `--wds-dialog-padding` (ผูกกับสมมติฐานว่า padding เท่ากันทุกด้าน)
- **ข้อเสนอ:** prop หรือ variant ของ `ModalBody` ที่ดันแถบไปชิดขอบ (เช่น `bleed="end"`)

### 3. ความกว้างของแถบ
DS ใช้ 0.375rem (6px) vaultessed ต้องการ 4px
- **ข้อเสนอ:** token `--wds-scrollbar-size` (ไม่เร่ง ถ้า 6px รับได้ ลบ override ได้)

## ฝั่ง vaultessed จะลบเมื่อ DS ปล่อย
บล็อก `.dialog-scroll` ใน `src/app/globals.css`

## อ้างอิง
`src/components/ui/dialog.tsx` (adapter) · ภาพรวมคำขออื่น: [design-system-requests.md](design-system-requests.md)
