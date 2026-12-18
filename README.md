# Edity — เว็บแอป (frontend)

เว็บแอปของ Edity สำหรับนายหน้า TikTok Shop และครีเอเตอร์สาย nano/micro มี 5 ส่วนหลัก

1. **ตัดคลิปด้วย AI** (`/studio`)
   - ส่งคลิปที่เคยตัดมา 1 คลิป พร้อมฟุตเทจใหม่ แล้ว Edity จะตัดให้แบบเดียวกัน
   - หรือพิมพ์บอกเองก็ได้ ระบบจะถามกลับเฉพาะเรื่องที่จำเป็น
   - แนบรูปของตัวเองได้สูงสุด 6 รูป (สินค้า รีวิว ป้ายโปร) Edity อ่านรูปแล้ววางลงในคลิปตรงช่วงที่พูดถึง ใช้เครดิตเพิ่มเล็กน้อย จุด i ข้างปุ่มบอกจำนวนจริงจาก backend
   - ระหว่างรอ หน้าจอมีแค่หัวข้อ แถบความคืบหน้า เรื่องสั้นของน้อง Edity และเกร็ดสำหรับครีเอเตอร์ ไม่บอกขั้นตอนภายใน
   - ผลลัพธ์เปิดแก้ต่อใน `/editor` ได้ทุกชิ้น
   - **Editor** (`/editor`) จัดหน้าแบบโปรแกรมตัดต่อทั่วไป: คลังสื่อซ้าย จอกลาง แผงปรับแต่งขวา ไทม์ไลน์ล่าง รายการฟีเจอร์ที่มี ที่เพิ่ม และที่ยังไม่มี อยู่ที่ [docs/EDITOR.md](docs/EDITOR.md) ผู้ช่วย AI เป็นน้อง Edity ที่ลากย้ายได้ กดแล้วเปิดแชตเป็นหน้าต่างลอย
2. **เทมเพลต** (`/templates`)
   - ใช้เทมเพลตแบบ CapCut ได้
   - สร้างเทมเพลตจากไอเดียด้วย AI ได้โดยไม่ต้องมีฟุตเทจ (`/templates/new`)
   - ตั้งราคาขายได้
3. **จ้างครีเอเตอร์ / งานจากแบรนด์** (`/hire`, `/jobs`)
   - ตลาดแบบ Fastwork เงินพักไว้ที่ Safe Pay
   - ออเดอร์เดินตามขั้นนี้ที่ `/orders/[id]`: ชำระเงิน → ส่งร่าง → อนุมัติหรือขอแก้ → ลงโพสต์ → ยืนยันแล้วปล่อยเงิน
4. **Creator Hub** (`/hub`) ที่ทำงานของครีเอเตอร์ แยกเมนูของตัวเอง
   - โปรไฟล์ที่นายจ้างเห็น บริการที่ขาย ผลงานและคลังวิดีโอ (เก็บไฟล์ได้เมื่อใช้ Pro) แพลนเนอร์งานและรายรับ และแพ็กเกจ
5. **สำหรับนายจ้าง** (`/employer`)
   - ข้อมูลนายจ้าง ให้ AI ช่วยหาครีเอเตอร์จากบรีฟ ค้นหาเอง เก็บรายชื่อ ลงประกาศงาน และออเดอร์ที่จ้าง

บัญชีเดียวเป็นได้ทั้งครีเอเตอร์และนายจ้าง ผลตรวจ UX และแผนถัดไปอยู่ที่ [docs/CREATOR_HUB_REVIEW.md](docs/CREATOR_HUB_REVIEW.md)

เข้าสู่ระบบที่ `/auth/sign-in` (Better Auth) ดู แก้ หรือปิดสิ่งที่ AI จำไว้ชั่วคราวได้ที่ `/account` ส่วนการชำระเงินทุกจุดยังเป็นการจำลอง

## รันในเครื่อง

ต้องรัน 2 ตัวคู่กัน คือ backend ([edity_backend](https://github.com/Natthaphatpiw/edity_backend)) และเว็บนี้

ฐานข้อมูลอยู่ที่ Supabase และไฟล์ (ปกเทมเพลต คลิปร่างในออเดอร์) อยู่ที่ Cloudflare R2 ทั้งสองต่อผ่าน backend เท่านั้น
ก่อนรันครั้งแรกให้ทำตาม [`supabase/README.md`](https://github.com/Natthaphatpiw/edity_backend/blob/main/supabase/README.md) ของ backend: วาง `schema.sql` และ `seed.sql` ใน SQL Editor แล้วใส่ `DATABASE_URL` กับ `BLOB_READ_WRITE_TOKEN` ใน `.env` ของ backend

```bash
# terminal 1 — backend (DATABASE_URL, คีย์ Gemini และคีย์ของที่เก็บไฟล์ R2 อยู่ที่ .env ของ backend)
cd ../edity_backend
npm install
cp .env.example .env
npm run dev          # http://localhost:8787 — เปิด /health ต้องเห็น "db": true
```

```bash
# terminal 2 — เว็บ
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8787
npm run dev                  # http://localhost:3000
```

ข้อมูลตัวอย่าง (ครีเอเตอร์ บริการ งาน และเทมเพลต) มาจาก seed ของ backend และติดป้าย "ตัวอย่าง" ไว้ทุกชิ้น ถ้าอยากล้างข้อมูลที่สร้างระหว่างทดลองในฐานข้อมูล dev ให้รัน `npm run db:reset` ในโฟลเดอร์ backend คำสั่งนี้ลบข้อมูลทุกตารางแล้วใส่ข้อมูลตัวอย่างใหม่ บัญชีทดลองทั้งหมดจะหายไปด้วย

ในโหมดทดลอง ออเดอร์ที่จ้างครีเอเตอร์ตัวอย่างจะให้ผู้ว่าจ้างกดแทนฝั่งครีเอเตอร์ได้ จึงลองได้ครบทุกขั้นด้วยบัญชีเดียว

## โครงสร้าง

| ที่อยู่ | ทำอะไร |
|---|---|
| `src/app/(site)/` | หน้าเว็บทั้งหมด ยกเว้น editor (ใช้ header/footer ร่วมกัน) |
| `src/app/editor/` | ห้องตัดต่อเต็มจอ |
| `src/components/studio/` | โต๊ะตัดคลิปตามสไตล์ (StyleDesk) และหน้าทำงาน/ผลลัพธ์ (Studio) |
| `src/components/editor/` | ห้องตัดต่อ: แถบบน คลังสื่อ จอ แผงปรับแต่ง ไทม์ไลน์ คีย์ลัด (`shortcuts.ts`) และผู้ช่วย (`Assistant.tsx`, `assistant/`) |
| `src/components/mascot/` | น้อง Edity แบบเวกเตอร์ที่ขยับได้ เรื่องสั้นบนหน้ารอ (`stories/`) และเกร็ดระหว่างรอ (`tips.ts`) |
| `src/components/templates/` | ร้านเทมเพลต หน้ารายละเอียด และตัวสร้างเทมเพลตด้วย AI |
| `src/components/market/` | จ้างครีเอเตอร์ โปรไฟล์ งานจากแบรนด์ และห้องออเดอร์ |
| `src/app/hub/`, `src/app/employer/` | สองพื้นที่ทำงาน ใช้โครงเดียวกัน (`src/components/workspace/`) ไม่มี header/footer ของเว็บ |
| `src/components/workspace/` | โครงพื้นที่ทำงาน (เมนูข้าง หัวหน้า) และชิ้นส่วนฟอร์มที่ใช้ร่วมกัน |
| `src/components/hub/` | หน้าใน Creator Hub: หน้าหลัก โปรไฟล์ บริการ ผลงาน/คลังวิดีโอ แพ็กเกจ และ `planner/` |
| `src/components/employer/` | หน้าฝั่งนายจ้าง: หน้าหลัก ตัวช่วยหาครีเอเตอร์ ค้นหา รายการที่เก็บไว้ ประกาศ ออเดอร์ ข้อมูลนายจ้าง |
| `src/components/account/` | เข้าสู่ระบบทดลอง และหน้าบัญชี (สิ่งที่ AI จำ เทมเพลต ออเดอร์ โปรไฟล์) |
| `src/components/ui/` | ชิ้นส่วนกลาง เช่น Phone, Note, Mark, Button, SampleTag |
| `src/lib/api/` | client, session, hooks และ type ที่ใช้คุยกับ backend |
| `src/lib/templates/` | แปลง template spec เป็นโปรเจกต์ editor และเติมคลิปลงช่อง |
| `src/lib/ai/` | ฝั่ง client ของ pipeline AI (ส่งงาน รับขั้นตอน ใช้คลิปตัวอย่าง อ่านและจัดวางรูปของผู้ใช้ ตรวจแผนด้วยโค้ด) |
| `src/lib/site/legal.ts` | ข้อมูลผู้ให้บริการที่หน้า `/terms` และ `/privacy` ใช้ ค่าที่เว้นว่างจะไม่ถูกแสดง ต้องกรอกก่อนเปิดใช้จริง |

แนวทางออกแบบและ token อยู่ที่ `DESIGN.md` และ `src/app/globals.css` ส่วนบริบทผลิตภัณฑ์อยู่ที่ `PRODUCT.md`

## ตรวจก่อนส่ง

```bash
npx tsc --noEmit
npm run lint
npm run build
```

เอกสารระบบ AI: [docs/AI_SYSTEM_DESIGN.md](docs/AI_SYSTEM_DESIGN.md) · โมเดลแต่ละตัว ผลวัด และวิธีวัดซ้ำ: [docs/AI.md ของ backend](https://github.com/Natthaphatpiw/edity_backend/blob/main/docs/AI.md) · สร้างคลังเสียงใหม่: `node scripts/gen-audio.mjs`
