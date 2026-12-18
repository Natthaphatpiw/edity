# ชุดทดสอบ Phase 4 ของ Video Editor

สคริปต์ชุดนี้สร้างสื่อทดสอบ สร้างโปรเจกต์ด้วยคำสั่งตัดต่อของเว็บเอง ส่งออกบนเว็บ และตรวจไฟล์ส่งออกของทุกระบบ ผลและวิธีอ่านผลอยู่ใน [แผน หัวข้อ 5.1](../../docs/UX_UI_Phone_plan.md#p4-results)

สื่อทุกเฟรมพิมพ์เลขเฟรมของตัวเองเป็นรหัสบล็อก 8x12 แถว 0–1 เป็นเลข 16 บิต แถว 2–3 เป็นเลขเดียวกันกลับสี จึงอ่านได้โดยไม่ต้องตั้งค่าความสว่าง เสียงมีบี๊บ 1 kHz ทุกวินาทีเต็ม เพลง 2 kHz ที่ครึ่งวินาที และเสียงประกอบ 3 kHz

## ต้องมี

- `ffmpeg` และ `ffprobe`
- Node 22 ขึ้นไป, `esbuild` และ `playwright` (ไม่ได้อยู่ใน dependencies ของเว็บ ชี้ที่ติดตั้งไว้ด้วย `P4_ESBUILD` และ `P4_PLAYWRIGHT`)
- Google Chrome (เปลี่ยนที่อยู่ด้วย `P4_CHROME`)
- เว็บที่รันในเครื่อง ค่าเริ่มต้น `http://localhost:3000` (เปลี่ยนด้วย `P4_WEB`)

## ลำดับการรัน

ใช้โฟลเดอร์หลักฐานโฟลเดอร์เดียว เช่น `~/Edity-Phase4` ทุกคำสั่งรันจากโฟลเดอร์ของ repo เว็บ

1. `python3 scripts/phase4/gen.py <โฟลเดอร์>/media` สร้างสื่อทดสอบ
2. `python3 scripts/phase4/check.py calibrate <โฟลเดอร์>` ตรวจว่าสื่อต้นฉบับอ่านรหัสได้ครบ
3. `node scripts/phase4/build-projects.cjs <โฟลเดอร์>` สร้าง `projects/*.json` ทุกกรณี
4. `node scripts/phase4/web-run.cjs <โฟลเดอร์> [กรณี ...]` ส่งออกบนเว็บ ใส่ `recovery` เพื่อทดสอบยกเลิก ส่งออกใหม่ และไฟล์หาย
5. `node scripts/phase4/ui-web.cjs <โฟลเดอร์>` ตรวจการควบคุมบนเว็บ พิมพ์เวลา เลื่อนทีละเฟรม ซูม และ Undo
6. แอปทั้งสองใช้ชุดทดสอบ `Phase4Exports` ซึ่งรันเฉพาะเมื่อส่งโฟลเดอร์เข้าไป
   - iPhone: ตั้ง `TEST_RUNNER_P4_DIR=<โฟลเดอร์>` แล้วรัน `-only-testing:EdityTests/Phase4Exports`
   - Android: คัดลอก `media` และ `projects` ไปที่ `files/p4` ของแอป แล้วรัน `com.edity.app.editor.export.Phase4Exports` ผลอยู่ใน `files/p4`
7. `zsh scripts/phase4/summ.sh <โฟลเดอร์> <web|ios|android>` ตรวจไฟล์ส่งออกของระบบนั้นทีละไฟล์ บรรทัดท้ายบอก PASS หรือ FAIL
8. `python3 scripts/phase4/geom.py <ไฟล์>` วัดกรอบภาพของกรณี E03

`check.py` ใช้กฎเดียวกับ editor ทั้งสามระบบ เวลาต้นฉบับที่อยู่ก่อนขอบเฟรมไม่เกิน 2 ms นับเป็นเฟรมนั้น
