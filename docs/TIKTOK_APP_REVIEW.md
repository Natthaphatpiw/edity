# ยื่นขอใช้ Display API ของ TikTok

งาน C1 ใน `plan_dev.md` ไฟล์นี้คือสิ่งที่ต้องกรอกและส่งให้ TikTok ตรวจ ข้อความภาษาอังกฤษคัดลอกไปวางได้เลย อ้างอิงหน้า App Review Guidelines, Create an app, Add a sandbox และ Login Kit for Web ของ developers.tiktok.com ฉบับเดือนพฤศจิกายน 2569

หน้า "สถิติช่อง" ใช้งานได้ครบโดยไม่ต้องรอ TikTok เพราะครีเอเตอร์กรอกตัวเลขเองได้ การยื่นนี้เพิ่มทางให้ TikTok ส่งตัวเลขมาเอง

## ก่อนยื่น

TikTok เขียนไว้ว่าจะไม่อนุมัติเว็บที่เป็นแค่หน้าแนะนำ แอปที่ยังพัฒนาหรือทดสอบอยู่ และแอปที่ใช้กันเองภายใน ตรวจสี่ข้อนี้ก่อน

1. นำงานรอบนี้ขึ้น `www.edityaicreate.com` แล้ว
2. กรอกชื่อผู้ให้บริการ ที่อยู่ และอีเมลติดต่อใน `src/lib/site/legal.ts` ตอนนี้ทุกช่องยังว่าง หน้านโยบายและข้อตกลงจึงยังไม่บอกว่าใครเป็นผู้ให้บริการ
3. หน้าข้อตกลงมีประโยค "ตอนนี้เป็นเวอร์ชันทดลอง" ถ้าพร้อมเปิดจริงให้แก้ก่อนยื่น เพราะผู้ตรวจอาจอ่านว่าแอปยังทดสอบอยู่
4. ลิงก์นโยบายและข้อตกลงต้องเห็นได้บนหน้าแรกโดยไม่ต้องเปิดเมนู ตอนนี้อยู่ในส่วนท้ายของทุกหน้าแล้ว

## 1. สร้างแอปใน TikTok for Developers

สมัครในนามบริษัทหรือองค์กรถ้ามี แล้วกรอกตามนี้

| ช่อง | ค่า |
|---|---|
| App name | `Edity` |
| App icon | ไฟล์ 1024 x 1024 px แบบ PNG หรือ JPG ไม่เกิน 5 MB ใช้ไอคอนของแอป iPhone ได้ |
| Category | หมวดที่ใกล้กับเครื่องมือทำวิดีโอหรือธุรกิจที่สุดในรายการ |
| Platforms | Web อย่างเดียว ทั้งสองแอปเปิดหน้าเว็บเดียวกันตอนเชื่อม |
| Website URL | `https://www.edityaicreate.com` |
| Terms of Service URL | `https://www.edityaicreate.com/terms` |
| Privacy Policy URL | `https://www.edityaicreate.com/privacy` |
| Products | Login Kit และ Display API |
| Scopes | `user.info.basic` `user.info.profile` `user.info.stats` `video.list` |
| Redirect URI | `https://www.edityaicreate.com/hub/channel/connected` |

ยืนยันโดเมน `edityaicreate.com` ที่เมนู URL properties ก่อนส่งตรวจ Redirect URI ต้องตรงทุกตัวอักษร ไม่มี `/` ต่อท้าย

**Description**

> Edity helps Thai creators make short product videos and find paid work with brands. Creators can connect their TikTok account to see how their own channel and recent videos are doing.

## 2. ข้อความอธิบายการใช้แต่ละสิทธิ์

> Edity is a web app for Thai creators. It has a video editor, a job board and a private page called Channel statistics. This request is only for that page.
>
> **Login Kit.** On Channel statistics the creator presses "เชื่อม TikTok" (Connect TikTok). Edity opens TikTok's own authorization page. After the creator agrees, TikTok returns them to Edity. Edity does not use TikTok to sign in to Edity accounts.
>
> **user.info.basic.** We read open_id only, to know which account the permission belongs to when we refresh or revoke it.
>
> **user.info.profile.** We read username and profile_deep_link. The page shows the creator which of their accounts is connected, with a link to it.
>
> **user.info.stats.** We read follower_count, likes_count and video_count. The page shows today's numbers. We save one reading a day, so the creator can see a graph of their own growth.
>
> **video.list.** We read the creator's most recent public videos: title, cover, link, time of posting, and the number of views, likes, comments and shares. The page lists these videos so the creator can see which ones did well.
>
> **Who sees the data.** Only the creator who connected the account. Brands and other users never see it. We do not use it to rank, search for or match creators, and we do not sell it or share it with third parties. Edity cannot post, comment or message with this permission.
>
> **How long we keep it.** Access and refresh tokens are encrypted. When the creator presses "ยกเลิกการเชื่อม TikTok" (Disconnect TikTok), Edity revokes the permission with TikTok and deletes the tokens, daily numbers and videos at once. Deleting the Edity account does the same.

## 3. วิดีโอสาธิต

ส่งได้สูงสุด 5 ไฟล์ ไฟล์ละไม่เกิน 50 MB ไฟล์เดียวก็พอถ้าเห็นครบทุกสิทธิ์ แอปที่ยังไม่เคยผ่านตรวจต้องถ่ายจาก sandbox และโดเมนในวิดีโอต้องตรงกับเว็บที่กรอกไว้ ให้เห็นแถบที่อยู่ของเบราว์เซอร์ตลอด

**เตรียม sandbox**
1. ในหน้าแอปสลับเป็น Sandbox แล้วกด Create Sandbox ใส่ product, scope และ Redirect URI ชุดเดียวกับข้อ 1
2. ที่ Sandbox settings หัวข้อ Target users กด Add account แล้วเข้าสู่ระบบด้วยบัญชี TikTok ของคุณเอง TikTok บอกว่าอาจใช้เวลาถึงหนึ่งชั่วโมงกว่าจะมีผล บัญชีนี้ควรมีคลิปสาธารณะสองสามคลิป
3. ใส่ client key และ secret ของ sandbox ใน Vercel ตามข้อ 4 แล้ว deploy API ใหม่

ระหว่างนี้ปุ่มเชื่อมจะขึ้นให้ผู้ใช้ทุกคนเห็น แต่ใช้ได้เฉพาะบัญชีใน Target users ถ่ายเสร็จแล้วลบค่าออกจนกว่าจะผ่านตรวจ หน้าสถิติจะกลับไปเป็นแบบกรอกเองทันที

**ลำดับในวิดีโอ** พูดหรือใส่คำบรรยายภาษาอังกฤษกำกับ

1. เปิด `www.edityaicreate.com` เลื่อนให้เห็นลิงก์นโยบายและข้อตกลงท้ายหน้า
2. เข้าสู่ระบบ เปิดงานของฉัน แล้วเลือกสถิติช่อง
3. กดเชื่อม TikTok ให้เห็นหน้าขออนุญาตของ TikTok ครบทั้งสี่สิทธิ์ แล้วกดอนุญาต
4. กลับมาที่ Edity ให้เห็นชื่อบัญชีและลิงก์ (`user.info.basic`, `user.info.profile`)
5. ชี้ผู้ติดตาม ยอดถูกใจ จำนวนคลิป และกราฟ (`user.info.stats`)
6. เลื่อนรายการคลิปล่าสุด ให้เห็นยอดดู ถูกใจ ความคิดเห็น และแชร์ (`video.list`)
7. กดยกเลิกการเชื่อม TikTok ยืนยัน แล้วให้เห็นว่าตัวเลขหายไป

## 4. ค่าที่ต้องใส่ใน Vercel ของ API

ใส่เองในหน้า Environment Variables ไม่ต้องส่งให้ใคร ครบทั้งสี่ค่าแล้วปุ่มเชื่อมจึงจะขึ้น

| ชื่อ | ค่า |
|---|---|
| `TIKTOK_CLIENT_KEY` | จากหน้าแอปของ TikTok |
| `TIKTOK_CLIENT_SECRET` | จากหน้าแอปของ TikTok |
| `TIKTOK_REDIRECT_URI` | `https://www.edityaicreate.com/hub/channel/connected` |
| `TIKTOK_TOKEN_KEY` | ผลของคำสั่งข้างล่าง ถ้าเปลี่ยนภายหลัง ทุกคนต้องเชื่อมใหม่ |

```bash
openssl rand -base64 32
```

## 5. หลังส่งตรวจ

- หน้าคู่มือทั้งสี่ไม่ได้บอกเวลาตรวจที่แน่นอน ถ้าไม่ผ่าน TikTok จะเขียนเหตุผลใน Review comments แก้แล้วส่งใหม่ได้
- ผ่านแล้วเปลี่ยน client key และ secret เป็นชุด Production แล้ว deploy API ใหม่
- ถ้าวันหน้าอยากให้แบรนด์เห็นตัวเลขจาก TikTok บน Media Kit ต้องยื่นขอใหม่พร้อมอธิบายการใช้แบบนั้น ระหว่างนี้ระบบไม่ส่งตัวเลขนี้ออกไปที่ใด
