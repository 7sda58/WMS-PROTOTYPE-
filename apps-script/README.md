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
