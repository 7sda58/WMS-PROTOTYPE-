# ติดตั้ง Google Sheet (ข้อมูลกลาง)

1. สร้าง Google Sheet ใหม่ ตั้งชื่อเช่น "Digital Stock Data"
2. เมนู **ส่วนขยาย (Extensions) > Apps Script**
3. ลบโค้ดเดิมทั้งหมด แล้ววางโค้ดจากไฟล์ `Code.gs` นี้ กด 💾 บันทึก
4. ด้านบนเลือกฟังก์ชัน `setup` แล้วกด **เรียกใช้ (Run)** > อนุญาตสิทธิ์ด้วยบัญชี Google ของคุณ
   (ถ้าขึ้น "Google hasn't verified this app" ให้กด Advanced > Go to ... (unsafe) เพราะเป็นสคริปต์ของคุณเอง)
   Sheet จะมีแท็บ Plan, ScanLog, Locations
5. กด **การทำให้ใช้งานได้ (Deploy) > การทำให้ใช้งานได้รายการใหม่ (New deployment)**
   - ประเภท: **เว็บแอป (Web app)**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - กด Deploy แล้วคัดลอก **Web app URL** (ลงท้ายด้วย `/exec`)
6. ส่ง URL นั้นให้ Claude (หรือใส่ใน `config.js` เอง)

แท็บ Locations: ใส่ `item` กับ `location` ได้เลย หน้าเว็บจะใช้ location นี้แทนค่าสมมติภายใน 15 วินาที

## อัปเดตโค้ด (เมื่อมีเวอร์ชันใหม่)
1. เปิด Apps Script เดิม ลบโค้ดทั้งหมด วางโค้ด `Code.gs` ใหม่ กดบันทึก
2. **Deploy > Manage deployments** > กดรูปดินสอ ✏️ > Version: **New version** > Deploy
   (URL เดิมใช้ต่อได้ ไม่ต้องเปลี่ยน)

## อัปเดตข้อมูลรายวัน
- **Item / On Hand / Ordered:** หน้า Supervisor > Data Management > Item Master > **Import SL8 file (daily)** เลือกไฟล์ Item Detail (.xls) จาก SL8
- **แผนรับเข้า:** Receiving > Add Delivery Plan > Import (หรือ Staff > รับของเข้า > + เพิ่ม PO > นำเข้าไฟล์ Excel) แถวที่ซ้ำจะถูกข้าม
- **Location จริง:** Supervisor > Data Management > Location Master > **Import Excel** เลือกไฟล์ที่มีคอลัมน์ `Item` และ `Loc` (เช่น ชีต Master data ใน Data.xlsx)
  รายการที่เป็น #N/A = ยังไม่มี Location (หน้าเว็บขึ้น "ไม่มี Location ติดต่อหัวหน้า") ทำเพิ่มแล้ว Import ไฟล์ใหม่ทับได้เรื่อยๆ
  (ต้องอัปเดต Code.gs เป็นเวอร์ชันนี้ก่อน ตามหัวข้อ "อัปเดตโค้ด")
