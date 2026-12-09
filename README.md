# Edity — เว็บแอป (frontend)

เว็บแอปของ Edity สำหรับนายหน้า TikTok Shop และครีเอเตอร์สาย nano/micro มี 3 ส่วนหลัก

1. **ตัดคลิปด้วย AI** (`/studio`)
   - ส่งคลิปที่เคยตัดมา 1 คลิป พร้อมฟุตเทจใหม่ แล้ว Edity จะตัดให้แบบเดียวกัน
   - หรือพิมพ์บอกเองก็ได้ ระบบจะถามกลับเฉพาะเรื่องที่จำเป็น
   - ผลลัพธ์เปิดแก้ต่อใน `/editor` ได้ทุกชิ้น
2. **เทมเพลต** (`/templates`)
   - ใช้เทมเพลตแบบ CapCut ได้
   - สร้างเทมเพลตจากไอเดียด้วย AI ได้โดยไม่ต้องมีฟุตเทจ (`/templates/new`)
   - ตั้งราคาขายได้
3. **จ้างครีเอเตอร์ / งานจากแบรนด์** (`/hire`, `/jobs`)
   - ตลาดแบบ Fastwork เงินพักไว้ที่ Safe Pay
   - ออเดอร์เดินตามขั้นนี้ที่ `/orders/[id]`: ชำระเงิน → ส่งร่าง → อนุมัติหรือขอแก้ → ลงโพสต์ → ยืนยันแล้วปล่อยเงิน

การเข้าสู่ระบบตอนนี้เป็นโหมดทดลอง (`/login`) ใช้เพื่อให้ AI จำสไตล์และกฎของแต่ละคนได้ ดูและแก้สิ่งที่ AI จำไว้ได้ที่ `/account`

## รันในเครื่อง

ต้องรัน 2 ตัวคู่กัน คือ backend ([edity_backend](https://github.com/Natthaphatpiw/edity_backend)) และเว็บนี้

ฐานข้อมูลอยู่ที่ Supabase และไฟล์ (ปกเทมเพลต คลิปร่างในออเดอร์) อยู่ที่ Vercel Blob ทั้งสองต่อผ่าน backend เท่านั้น
ก่อนรันครั้งแรกให้ทำตาม [`supabase/README.md`](https://github.com/Natthaphatpiw/edity_backend/blob/main/supabase/README.md) ของ backend: วาง `schema.sql` และ `seed.sql` ใน SQL Editor แล้วใส่ `DATABASE_URL` กับ `BLOB_READ_WRITE_TOKEN` ใน `.env` ของ backend

```bash
# terminal 1 — backend (DATABASE_URL, คีย์ Gemini และ Blob token อยู่ที่ .env ของ backend)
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
| `src/components/templates/` | ร้านเทมเพลต หน้ารายละเอียด และตัวสร้างเทมเพลตด้วย AI |
| `src/components/market/` | จ้างครีเอเตอร์ โปรไฟล์ งานจากแบรนด์ และห้องออเดอร์ |
| `src/components/account/` | เข้าสู่ระบบทดลอง และหน้าบัญชี (สิ่งที่ AI จำ เทมเพลต ออเดอร์ โปรไฟล์) |
| `src/components/ui/` | ชิ้นส่วนกลาง เช่น Phone, Note, Mark, Button, SampleTag |
| `src/lib/api/` | client, session, hooks และ type ที่ใช้คุยกับ backend |
| `src/lib/templates/` | แปลง template spec เป็นโปรเจกต์ editor และเติมคลิปลงช่อง |
| `src/lib/ai/` | ฝั่ง client ของ pipeline AI (ส่งงาน รับขั้นตอน ใช้คลิปตัวอย่าง) |

แนวทางออกแบบและ token อยู่ที่ `DESIGN.md` และ `src/app/globals.css` ส่วนบริบทผลิตภัณฑ์อยู่ที่ `PRODUCT.md`

## ตรวจก่อนส่ง

```bash
npx tsc --noEmit
npm run lint
npm run build
```

เอกสารระบบ AI: [docs/AI_SYSTEM_DESIGN.md](docs/AI_SYSTEM_DESIGN.md) · สร้างคลังเสียงใหม่: `node scripts/gen-audio.mjs`
