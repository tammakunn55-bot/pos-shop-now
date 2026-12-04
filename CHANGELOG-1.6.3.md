# SMART-POS 1.6.3 — Change Log

## Database / RPC
- เพิ่ม `public.upsert_party(...)` และ grant execute ให้ authenticated พร้อมตรวจสิทธิ์เพิ่ม/แก้ไขคู่ค้า
- ปรับ `post_doc`, `create_po`, `settle_party`, `adjust_stock` ให้ตรวจ active user/permission ก่อน idempotency
- เพิ่ม transaction advisory locks สำหรับ request IDs
- เพิ่ม row locking ให้กะก่อนบันทึกเอกสารและรายการชำระเงิน
- ป้องกันรับสินค้าเกิน PO และบังคับ supplier / PO line / unit ให้ตรงกัน
- ปรับ return ให้ต้องอ้างอิง sale เดิม ตรวจจำนวนคืนตาม SKU+unit และใช้ราคากับ VAT จากเอกสารต้นทาง
- ป้องกัน VOID ใบขายที่มี RETURN ที่ยังไม่ถูกกลับรายการ
- ป้องกันจำนวนเงิน/ราคา/ส่วนลดติดลบและยอดชำระเกินยอดสุทธิ
- ทำ stock adjustment ให้บันทึก request key แม้ delta เป็นศูนย์
- จำกัด column SELECT ของ `skus` โดยไม่เปิด `cost`; `catalog_snapshot()` เปิดเผยต้นทุนเฉพาะผู้มีสิทธิ์

## UI
- หน้าการเงินใช้ `upsert_party` RPC เท่านั้น ไม่มี fallback ไปเขียนตาราง `parties` โดยตรง
- อัปเดต app version และ service-worker cache key เป็น 1.6.3

## Verification
- 31 Node tests ผ่าน
- JavaScript syntax check ผ่าน
- build script compile ผ่าน
- ยังไม่มีการ execute SQL บน Supabase staging/production


## Mobile sales / product maintenance refinement
- Replaced the always-visible checkout card with a hideable floating cart panel and a fixed cart launcher showing line count and total.
- Added device-local parked bills (up to 30), preserving cart lines, quantities, selected units, payment method, received amount, discount and customer; parked bills can be resumed or deleted.
- Restoring a parked bill refuses incomplete item data and reuses the latest catalog SKU/unit records when available.
- Added active/inactive product filtering and reorganized product controls for narrow screens.
- Bumped the service-worker shell cache to ensure updated UI assets are installed.
