# Edity Studio — เอกสารออกแบบระบบ AI ตัดต่อวิดีโอ และระบบ Editor

> เวอร์ชัน 2 · 9 ธ.ค. 2026 · ใช้คู่กับโค้ดใน repo นี้ (Next.js 16.5 + @google/genai 3.8 + mediabunny 1.66)
> v2: หน้าแรกแบบ “อัปคลิป → พิมพ์ → ได้วิดีโอ”, แชทสั่งแก้เฉพาะจุด (revise/patch), ระบบสำรองเมื่อ Gemini ไม่ว่าง, ผลทดสอบกับ Gemini จริง

---

## 0. สรุปสั้น ๆ

**แนวคิดหลัก:** ทำ “ห้องตัดต่อที่เครื่องมือครบ” ให้เสร็จก่อน แล้วให้ AI ทำตัวเหมือนคนตัดต่อ คือดูคลิป จดบันทึก วางแผน แล้วกดใช้เครื่องมือชุดเดียวกับที่คนใช้ ผลที่ AI ทำจึงเป็นคลิป ข้อความ และเสียงจริงบนไทม์ไลน์ ผู้ใช้แก้ต่อได้ทุกชิ้นและกด Undo ได้

```
ผู้ใช้พิมพ์ "ตัดต่อคลิปรีวิวน้ำหอมอันนี้ให้ดูน่าสนใจหน่อยสำหรับวัยรุ่นที่ชอบน้ำหอม"
      │
      ▼
[0] Signal pass (ในเบราว์เซอร์)   ฟังเสียงจริง หา “ช่วงเงียบ” แบบแม่นระดับ 20ms + waveform
      ▼
[1] LLM1  Refine                  คำสั่งสั้น ๆ → CreativeBrief (กลุ่มเป้าหมาย สไตล์ ฮุก จังหวะ เสียง ข้อห้าม)
      ▼
[1.5] LLM1.5 Analyze ×N (ขนาน)    อัปไฟล์ครั้งเดียว → หั่นทีละ 2 นาทีด้วย start/end offset → ถอดเสียง ฉาก
      │                           ตัดสินช่วงเงียบ (ตัด/เก็บ/ย่อ) คำเติม เทคซ้ำ ไฮไลต์ คำเคลมเสี่ยง
      ▼ merge → VideoUnderstanding (ทั้งคลิป)
[2] LLM2  Plan                    วางแผนตัดต่อเป็น EditScript: segments (ช่วงที่เก็บ) + ops (text/captions/sfx/music/zoom/sticker/effect) + why
      ▼
[3] LLM3  Review                  QA ตามเช็กลิสต์ (เทคนิค ฮุก ความยาว เซฟโซน คำเคลม การเปิดเผยโฆษณา) → EditScript ฉบับสุดท้าย (JSON)
      ▼
[4] Validator ── error? ──► LLM3 ซ่อม 1 รอบ
      ▼
[5] Compiler (deterministic)      แปลงเวลา “ต้นฉบับ” → “ไทม์ไลน์” สร้างคลิปจริงด้วย ops ชุดเดียวกับ UI → commit (Undo ได้ 1 ครั้ง)
      ▼
Preview / แก้มือ / Export MP4 ในเบราว์เซอร์ (WebCodecs) — ไม่ต้องมีเซิร์ฟเวอร์ ffmpeg
```

**สิ่งที่ทำเสร็จแล้วใน repo นี้**
- **หน้าแรก = เครื่องมือ** (Quick flow): อัปคลิป → พิมพ์สิ่งที่อยากได้ → กดปุ่มเดียว → ได้วิดีโอ MP4 พร้อมดาวน์โหลด ไม่ต้องเห็นหน้า Editor เลย (ดู §7.9)
- ปุ่ม “แก้ไขละเอียดใน Editor” พาโปรเจกต์ แชท และความจำของ AI ไปต่อใน Editor ได้ทันที
- แชทสั่งแก้เฉพาะจุด เช่น “ตัวหนังสือคำว่า น้ำหอมคุณภาพ ให้เล็กกว่านี้แล้วขยับมาตรงกลางหน่อย” แก้เฉพาะชิ้นนั้นภายใน ~10 วิ และกด Undo ได้ (ดู §7.10)
- Editor แบบ CapCut ที่มีแผงเครื่องมือ 10 แท็บ, Preview แบบ canvas, Timeline หลายแทร็ก, Inspector, Undo/Redo, บันทึกอัตโนมัติ และ Export MP4/WebM
- API 7 ตัว (`/api/ai/status|upload|refine|analyze|plan|review|revise`) ที่เรียก Gemini ผ่าน `ai.interactions.create`
- ระบบสำรอง: ถ้า Gemini Neon ไม่ว่าง (503) จะสลับไปรุ่นอื่นอัตโนมัติ และถ้าทุกรุ่นไม่ว่าง ผู้ใช้ก็ยังได้คลิปจากตัววางแผนในเครื่อง (ดู §7.11)
- “โหมดจำลอง” ที่ใช้กฎในเครื่องแทน LLM เมื่อยังไม่มี `GEMINI_API_KEY` ทำให้ทั้งระบบรันได้ทันที

---

## 1. เป้าหมายและผู้ใช้

| | |
|---|---|
| ผู้ใช้หลัก | ครีเอเตอร์สายรีวิว ป้ายยา TikTok Shop affiliate, KOL/KOC ระดับ nano–micro, เจ้าของแบรนด์เล็กที่ทำคลิปเอง |
| งานหลัก | ฟุตเทจดิบจากมือถือ (พูดหน้ากล้อง + โชว์สินค้า) → คลิปสั้น 9:16 / 3:4 พร้อมโพสต์ |
| คำมั่นของระบบ | พิมพ์ภาษาไทยธรรมดาแล้วได้คลิปที่ตัดเหมือนคนตัด แก้ต่อได้ทุกชิ้น ภาษาไทยถูกต้อง (ซับ ฟอนต์ การตัดบรรทัด) และปลอดภัยด้านคำเคลมและการเปิดเผยโฆษณา |

---

## 2. ผลวิจัยพฤติกรรมครีเอเตอร์ TikTok / Lemon8 (สรุปเพื่อออกแบบ)

> ตัวเลขทั้งหมดมีที่มาตามเลขอ้างอิงในหัวข้อ 2.7 ข้อที่มี **[อนุมาน]** คือการตีความของทีม ไม่ใช่ข้อมูลจากแหล่งอ้างอิง

### 2.1 ใครคือผู้ใช้
- TikTok Shop ไทยมีครีเอเตอร์ที่ติดตะกร้ามากกว่า 3 ล้านคน และผู้ขายมากกว่า 5 ล้านราย [1] คนไทยที่ใช้อินเทอร์เน็ตมากกว่า 8 ใน 10 ใช้ TikTok ทุกเดือน [2] สำหรับบางแบรนด์ affiliate สร้างยอดขายใน TikTok Shop ได้ราว 60% [3]
- ค่าตัวต่อคลิป: nano ฿1–5K, micro ฿5–25K, macro ฿25–120K [4] การใช้ nano/micro โตขึ้นเพราะวัดยอดขายได้ [5]
- ความถี่โพสต์ของ affiliate คือ 1–3 คลิปต่อวัน และ 3–5 คลิปต่อวันเมื่ออยากโต [6] → **ต้องตัดเร็วและทำทีละหลายคลิป**
- ความยาว: คลิปสินค้าส่วนใหญ่ยาว 9–30 วิ ที่ดีที่สุดราว 15–22 วิ [8] ฮุกต้องอยู่ใน 3–6 วิแรก [9] Lemon8 รับวิดีโอได้ไม่เกิน 60 วิ อัตราส่วน 3:4 [10]
- ทุกวันนี้ครีเอเตอร์ถ่ายด้วยมือถือ ตัดใน CapCut แล้วโพสต์พร้อมลิงก์สินค้า CapCut เป็นแอปตัดต่อที่มีคนโหลดมากที่สุดในปี 2025 [11]
- จ้างคนตัดบน Fastwork ราว ฿300–1,500 ต่อคลิป [14][15] ซึ่งถือว่าแพงเมื่อเทียบกับค่าตัว nano **[อนุมาน]** ดีมานด์ “ตัดเองด้วย AI” จึงสูง

### 2.2 รูปแบบการตัดที่ได้ผล
- **แนวทางทางการของ TikTok:** บอกคุณค่าใน 3 วิแรก ใช้ 9:16 ที่ 720p ขึ้นไป ข้อความบนจอ 5–10 คำต่อวินาที อยู่ในเซฟโซน หน้าตาดูทำเองได้ ปิดท้ายด้วย CTA ชัด ๆ [16][17] เซฟโซนแบบคร่าว ๆ คือเว้นด้านบนราว 6% ด้านล่างราว 12–18% และห้ามทับคอลัมน์ไอคอนทางขวา [18]
- **โครงคลิป TikTok Shop:** ฮุก → ข้อความหลัก → CTA ที่ทั้งพูดและขึ้นจอ (เพราะคนดูปิดเสียงเยอะ) ฟอร์แมตหลักคือรีวิวส่วนตัว ก่อน-หลัง แกะกล่อง และสอนใช้ [9][19]
- **สไตล์ป้ายยาแบบไทย:** เปิดด้วยปัญหาหรือผลลัพธ์ ไม่เปิดว่า “วันนี้จะมารีวิว” ใช้โครง Problem → Solution → Result พูดเหมือนเพื่อน บอกข้อเสียเล็ก ๆ หนึ่งข้อเพื่อความน่าเชื่อ และใช้ CTA แบบนุ่ม [20]
- **ซับ:** ฟอนต์ไทยที่นิยมคือ Kanit, Prompt, Mitr, Noto Sans Thai, Sarabun [21] สไตล์ไวรัลคือตัวขาวขอบดำ เน้นคำสำคัญด้วยสีเหลืองหรือชมพู [23]
- **SFX:** วูบตอนเปลี่ยนช็อต, คลิกตอนสาธิต, ติ๊งตอนเน้นข้อความ, ตูมตอนเฉลยหรือมุก [24]
- **เพลง:** บัญชีธุรกิจต้องใช้ Commercial Music Library เท่านั้น [25] → **คลังเพลงของเราต้องปลอดลิขสิทธิ์**
- **จังหวะ [อนุมาน]:** ช่วงฮุกเปลี่ยนช็อตทุก 1–2 วิ หลังจากนั้นทุก 2–3 วิ และซูม punch-in ทุก 3–6 วิ

### 2.3 Lemon8
- ไทยเป็นตลาดใหญ่ที่สุดของ Lemon8 (36% ของผู้ใช้ ณ ก.ย. 2024) [26] ผู้ใช้เป็นผู้หญิงมากกว่า 60% บิวตี้ใช้ก่อนใคร คนเข้าถึงโพสต์ผ่านการค้นหามากกว่าผ่านผู้ติดตาม [27]
- “มีประโยชน์ก่อน สวยทีหลัง” ชื่อโพสต์ต้องมีคีย์เวิร์ดที่คนค้น และปกต้องดูเหมือนหน้าปกนิตยสาร [28] ใช้ฟอนต์บนปกไม่เกิน 2 แบบ [29] นิยมโทนพาสเทล [31]
- **ผลต่อการออกแบบ:** สไตล์ `lemon8-minimal` = 3:4, ช็อตยาว 2–4 วิ, ไม่มีหรือมี SFX น้อย, เพลงชิล, ฟอนต์ลายมือหรือตัวบาง, ฟิลเตอร์พาสเทล

### 2.4 Pain points ที่ระบบต้องแก้
| Pain point | หลักฐาน | สิ่งที่ Edity ทำ |
|---|---|---|
| ซับไทยผิด: คำพ้องเสียง ชื่อแบรนด์ คำทับศัพท์ เวลาเลื่อน | [32][33][34] | ให้ LLM1.5 ดูทั้งภาพและเสียง (ฉลากสินค้าช่วยสะกด) LLM1 ค้นข้อมูลสินค้าด้วย google_search และวางเวลาซับจากช่วงพูดจริงหลังตัด |
| ตัดบรรทัดไทยกลางคำ สระและวรรณยุกต์ลอย | [21] | ตัดบรรทัดด้วย `Intl.Segmenter('th', {granularity:'word'})` ใช้ฟอนต์ไทยฟรี (OFL) 8 แบบ และวาดลง canvas ซึ่งจัดรูปตัวอักษรไทยถูกต้อง |
| เสียเวลาตัดช่วงเงียบและคำเติม เอ่อ/อ่า/แบบว่า | [45][46] | Signal pass หาช่วงเงียบแบบแม่นยำ LLM1.5 ตัดสินว่าช่วงไหนเป็น “เงียบที่ตั้งใจ” (เช่น กำลังโชว์ขวด) และจับคำเติมกับเทคซ้ำ |
| CapCut ย้ายซับอัตโนมัติและการ export ไม่ติดลายน้ำไปอยู่ใน Pro | [36] | Export ไม่มีลายน้ำ เรนเดอร์ในเครื่องผู้ใช้ |
| คำเคลมผิดกฎ อย./TikTok Shop (“หายขาด”, “100%”, ก่อน-หลังแบบใช้ฟิลเตอร์) และการเปิดเผยโฆษณาตาม MOU สคบ. 10 ก.ย. 2026 | [39][40][41][42][43] | LLM1.5 ทำเครื่องหมายคำเคลมเสี่ยง LLM3 เขียนข้อความบนจอใหม่ให้ปลอดภัยและใส่ #โฆษณา ให้อัตโนมัติเมื่อบรีฟระบุ |
| เพลงติดลิขสิทธิ์สำหรับบัญชีธุรกิจ | [25] | คลังเพลงและ SFX ที่สังเคราะห์เอง ใช้เชิงพาณิชย์ได้ 100% |

### 2.5 คู่แข่งและช่องว่างตลาด
| เครื่องมือ | ทำอะไรได้ | ภาษาไทย |
|---|---|---|
| CapCut | AutoCut ตัดเงียบ, script-to-video, ซับ, จับคำเติม [45][46] | ซับได้ แต่ติด paywall และแม่นยำไม่พอ |
| Descript | แก้วิดีโอด้วยการแก้ข้อความ | **ไม่รองรับ** (รองรับเฉพาะภาษาที่ใช้อักษรละติน) [48] |
| Opus Clip | ตัดคลิปยาวเป็นคลิปสั้น ให้คะแนนไวรัล | ไม่มีไทยในรายการภาษา [49] |
| Submagic / Captions / VEED | ซับแอนิเมชัน ตัดเงียบ | บางตัวรองรับไทย มีปัญหาบัคและราคา [51]–[55] |

**ช่องว่าง [อนุมาน]:** ยังไม่มีเครื่องมือไหนรวมสิ่งเหล่านี้ไว้ด้วยกัน: ซับไทยแม่น ตัดคำเติมภาษาไทย ตัวอักษรไทยถูกต้อง เช็กคำเคลม อย./TikTok Shop มี CTA กดตะกร้า และแปลงคลิปเป็นเวอร์ชัน Lemon8 นี่คือตำแหน่งของ Edity

### 2.6 งานที่ควรให้ AI ทำ (เรียงตามความถี่ × เวลาที่ประหยัด × ความแย่ของเครื่องมือเดิมสำหรับภาษาไทย)
1. ซับไทยที่ตัดบรรทัดถูก มีคำศัพท์เฉพาะ และเน้นคีย์เวิร์ด ✅ (ทำแล้ว)
2. ตัดช่วงเงียบ คำเติม และเทคซ้ำ ✅
3. ฮุกใน 0–3 วิ ทั้งเฮดไลน์และการยกช่วงพีคมาไว้ต้นคลิป ✅
4. เช็กคำเคลมและการเปิดเผยโฆษณา ✅ (ระดับพรอมต์ + review)
5. ซูม punch-in ตามคำเน้น ✅ / reframe ตามหน้าคน ⏳ (roadmap)
6. วาง SFX ตามความถี่ของสไตล์ และลดเสียงเพลงอัตโนมัติตอนพูด ✅
7. เลือกเพลงตามพลังงานของคลิป ✅ / ตัดตามบีต ⏳
8. แทรก B-roll สินค้าตอนพูดถึง ⏳
9. CTA หรือป้ายราคาท้ายคลิป และเช็กเซฟโซน ✅
10. ทำฮุกหลายเวอร์ชัน, เวอร์ชัน Lemon8 (ปก/คารูเซล), brand kit ⏳

### 2.7 แหล่งอ้างอิง
[1] thairath.co.th/money/business_marketing/trends/2924013 · [2] nationthailand.com/business/economy/40053853 · [3] relevantaudience.com/ecommerce-marketing/anymind-thailand-tiktok-shop-affiliate-60-40-report · [4] sphereagency.com/articles/influencer-marketing-pricing-thailand · [5] biztalknews.com/article-review/nano-micro-influencer-marketing-2569-thailand-growth · [6] comsiam.com/tiktok-affiliate-account-growth-strategy · [8] rewarx.com/blogs/tiktok-shop-product-video-length-and-size-rules · [9] ppc.land/tiktok-shops-shoppable-video-content-guide-tells-creators-what-actually-works · [10] kapwing.com/resources/how-to-post-on-lemon8-and-build-an-audience · [11] apptweak.com/en/reports/most-downloaded-photo-video-apps · [14] fastwork.co/user/letsdesign/video-editing-39128342 · [15] fastwork.co/user/thititada/video-editing-34341682 · [16] ads.tiktok.com/help/article/creative-best-practices · [17] ads.tiktok.com/help/article/tiktok-reservation-topview · [18] predis.ai/resources/tiktok-safe-zone-guide · [19] marketthink.co/70295 · [20] qlc.co.th (บทความ “ป้ายยายังไงให้เนียน”, 8 ต.ค. 2026) · [21] comsiam.com/capcut-thai-font-tone-marks · [23] tiktok.com/discover/how-to-make-highlights-on-capcut · [24] lemon8-app.com/@aleebaba_academy/7582173303637459463 · [25] ads.tiktok.com/help/article/commercial-music-library · [26] kr-asia.com/bytedances-lemon8-borrows-from-xiaohongshu-but-can-it-keep-users-hooked · [27] campaignasia.com/article/is-lemon8-the-next-big-platform-for-niche-aesthetic-marketing/qnohokxqzcwq1eyiwwcq2vhyve · [28] relevantaudience.com/general-topics/what-is-lemon8-brand-guide · [29] lemon8-app.com/@soiitkha/7398815039903318529 · [31] lemon8-app.com/@piangfah.skin/7559239139934077458 · [32] mimoth.com/guides/capcut-ai-thai-caption-guide · [33] comsiam.com/capcut-thai-auto-captions · [34] appsumo.com/products/reelify-ai/reviews/love-the-simplicity-but-thai-caption-sup-383459 · [36] androidauthority.com/i-am-ditching-capcut-3545614 · [39] seller-th.tiktok.com/university/essay?knowledge_id=10008418 · [40] seller-my.tiktok.com/university/essay?knowledge_id=4852938032023313 · [41] fda.moph.go.th/news/1610in · [42] posttoday.com/ai-today/731935 · [43] thairath.co.th/news/politic/2958797 · [45] capcut.com/resource/autocut-for-videos · [46] capcut.com/tools/filler-words · [48] help.descript.com/script-editing/supported-transcription-languages.md · [49] help.opus.pro/docs/article/faqs · [51] submagic.co/auto-subtitle-generator/thai · [55] sonix.ai/resources/veed-io-review

---

## 3. สิ่งที่ได้จากการสำรวจ Edity (คอนเซ็ปต์เดิม) และ CapCut

**edityaicreate.com** วางตัวเป็น “AI ตัดคลิปรีวิว + ตลาดจ้างอินฟลู + Safe Pay” จุดขายฝั่งตัดต่อคือ:
- อัปฟุตเทจแล้วได้คลิปพร้อมโพสต์ใน 5 นาที
- ตัดช่วงเงียบอัตโนมัติ (ตัวอย่างบนเว็บ: 1:53 เหลือ 1:32)
- “ตัวหนังสือไม่บังหน้า” เพราะ AI จับตำแหน่งหน้าแล้ววางข้อความให้
- ซับขาวขอบดำ เฮดไลน์พาสเทล และฟีดเทมเพลตจากครีเอเตอร์จริง
- โพสต์ได้หลายแพลตฟอร์ม: TikTok, IG, FB, YouTube, Lemon8, Shopee, Lazada

ระบบนี้รองรับทุกข้อข้างต้น ข้อมูล `faceRegion` จาก LLM1.5 ใช้วางข้อความไม่ให้ทับหน้า และพรีเซ็ต `caption-classic` กับ `title-pastel` ตรงกับลุคบนเว็บ

**CapCut online editor:** หน้า editor ต้องล็อกอิน จึงสำรวจได้เฉพาะแผงที่เห็นก่อนล็อกอินร่วมกับฟีเจอร์ที่รู้จักกันทั่วไป แล้วนำโครงหน้าจอมาใช้ดังนี้

| CapCut | Edity |
|---|---|
| แถบเครื่องมือซ้าย: Media, Text, Captions, Audio, Stickers, Effects, Transitions, Filters | แถบซ้าย 10 แท็บ: สื่อ ข้อความ ซับ เพลง เสียง FX สติกเกอร์ เอฟเฟกต์ ทรานสิชัน ฟิลเตอร์ ขนาด |
| Preview ตรงกลางพร้อมเลือกอัตราส่วน | Preview แบบ canvas, ลากหรือย่อขยายวัตถุบนจอได้, มีเส้นเซฟโซน TikTok |
| Properties ด้านขวา | แท็บ “คุณสมบัติ” (Inspector) อยู่ข้างแท็บ “ผู้ช่วย AI” |
| Timeline แบบ magnetic main track | Main track แม่เหล็ก, overlay/text/audio/effect track, snap, trim, split, ripple delete |

---

## 4. สิ่งที่ถอดมาจาก open-source (และเรื่องไลเซนส์)

| Repo | ไลเซนส์ | สิ่งที่นำมาใช้ (เป็น “แนวคิด” ไม่ได้คัดลอกโค้ด) | ข้อควรระวัง |
|---|---|---|---|
| walterlow/freecut | MIT | **Headless JSON edit-op API** ที่รัน ops ผ่าน store action ชุดเดียวกับ UI → เป็นต้นแบบของ EditScript + compiler · pipeline การ export ด้วย mediabunny | `time-stretch.ts` เป็น SoundTouch (LGPL-2.1) ห้ามคัดลอก |
| OpenCut-app/OpenCut | MIT | repo หลักกลายเป็น rewrite ที่ยังว่างอยู่ จึงศึกษา **opencut-classic** แทน: ใช้ render path เดียวกันทั้ง preview และ export (`render(time)` → canvas → `CanvasSource`) และ `SceneExporter` ที่เรียบที่สุดในสามตัว | `soundtouchjs` เป็น LGPL |
| heychintan/openreel | MIT | **tool wrapper + validator ที่ส่ง error พร้อมคำแนะนำกลับให้ LLM แก้เอง** → เป็นต้นแบบของ validator และ repair loop | `@ffmpeg/core` เป็น GPL ห้ามใช้ในโค้ดปิด |

ข้อค้นพบสำคัญคือ **ทั้งสามตัวตัดบรรทัดภาษาไทยผิด** เพราะตัดที่ช่องว่างหรือ `\n` เท่านั้น Edity แก้ด้วย `Intl.Segmenter` ไลบรารีเข้ารหัสวิดีโอที่ใช้คือ `mediabunny` (MPL-2.0) ใช้เป็น dependency ได้โดยไม่ต้องเปิดโค้ดของเรา

---

## 5. สถาปัตยกรรมระบบ

```
┌────────────────────────────── Browser (client) ──────────────────────────────┐
│  Landing (/) ── sessionStorage['edity:pendingPrompt'] ──► Editor (/editor)   │
│                                                                              │
│  Zustand store (project, history, selection, signals)                        │
│    ├─ ops.ts       pure edit ops (split/trim/move/addClip/…) ◄── UI และ AI ใช้ชุดเดียวกัน │
│    ├─ render.ts    compositor Canvas2D (preview = export)                    │
│    ├─ playback.ts  pool <video>/<audio> + pre-seek + ducking                 │
│    ├─ export.ts    mediabunny: CanvasSink decode → CanvasSource(avc) + AAC   │
│    ├─ audio-analysis.ts  Signal pass (RMS 20ms, adaptive threshold)          │
│    └─ persist.ts   IndexedDB (ไฟล์) + localStorage (project JSON)             │
│                                                                              │
│  AI client: pipeline-client.ts → merge.ts → compiler.ts (validate+compile)   │
│             local-planner.ts (โหมดจำลอง)                                     │
└───────────────┬──────────────────────────────────────────────────────────────┘
                │ fetch JSON / multipart
┌───────────────▼──────────── Next.js Route Handlers (server) ─────────────────┐
│ /api/ai/status   configured? + models                                         │
│ /api/ai/upload   ai.files.upload → poll ACTIVE (ไฟล์อยู่ 48 ชม.)              │
│ /api/ai/refine   LLM1   (+ google_search)                                     │
│ /api/ai/analyze  LLM1.5 (video uri + start_offset/end_offset)                 │
│ /api/ai/plan     LLM2                                                         │
│ /api/ai/review   LLM3                                                         │
│ gemini.server.ts: runJson() = interactions.create + response_format(JSON schema) │
└───────────────┬──────────────────────────────────────────────────────────────┘
                ▼
        Gemini API (Files API + Interactions API, gemini-4-neon)
```

**เหตุผลของการออกแบบ**
- **คีย์ API อยู่ฝั่งเซิร์ฟเวอร์เท่านั้น** (`gemini.server.ts`) ไคลเอนต์คุยผ่าน route ของเราเท่านั้น
- **ตัดต่อและ export ในเบราว์เซอร์:** ไฟล์ผู้ใช้ไม่ต้องขึ้นเซิร์ฟเวอร์ ไม่มีค่า render farm และได้ความเป็นส่วนตัว ส่งขึ้นเฉพาะตอนให้ Gemini วิเคราะห์
- **Compositor ตัวเดียว** ทำให้สิ่งที่เห็นใน preview ตรงกับไฟล์ที่ export
- **LLM ไม่แตะ state โดยตรง:** LLM ส่ง EditScript (JSON) มาเท่านั้น โค้ด deterministic เป็นคนตรวจและแปลง จึงทดสอบได้ ย้อนกลับได้ และไม่มีทางที่ AI จะทำ project พัง

---

## 6. Data model ของ Editor (`src/lib/editor/types.ts`)

- เวลาเป็นวินาที (float), ตำแหน่ง x/y เป็นสัดส่วน 0–1 ของเฟรม, ขนาดตัวอักษรเป็น px โดยอ้างอิงเฟรมกว้าง 1080
- `Project { aspectRatio, fps, background: blur|black|white|สี, tracks[], clips[], assets[] }`
- `Track.kind`: `video` (main, แม่เหล็ก) · `overlay` · `text` · `audio` · `effect`
- `Clip` (union):
  - `video` / `image` / `audio`: มี `trimStart`, `speed`, `volume`, `fadeIn/Out`, `transform`, `filter`, `transition`, `zoom[]` (keyframe), `duck`, `loop`
  - `text`: `role` (title/caption/cta/price/label), `style` (font, size, weight, color, stroke, background, shadow, highlightColor…), `highlights[]`, `animationIn/Out`
  - `sticker` (emoji) · `effect` (flash/shake/zoom-pulse/vignette/blur/black-white/glow)
- ทุกคลิปมี `aiNote` เพื่อเก็บ “เหตุผลที่ AI ใส่ชิ้นนี้” ซึ่งแสดงใน Inspector และเป็นไอคอน ✦ บน Timeline

---

## 7. โฟลว์ AI แบบละเอียด

### 7.0 Signal pass (ไม่ใช้ LLM ทำในเบราว์เซอร์)
**ทำไมต้องมี:** LLM บอกเวลาไม่แม่นในระดับเฟรม แต่การตัดช่วงเงียบต้องแม่นระดับ 50–100ms ไม่งั้นเสียงจะขาด

**ขั้นตอน**
1. Decode เสียงเป็น 16 kHz mono (`decodeAssetAudio`)
2. คำนวณ RMS dB ทุก 20ms
3. คำนวณ threshold แบบปรับตามคลิป: `max(-52, min(-28, min(noiseFloor+10, speechLevel-14)))` โดย noiseFloor = เปอร์เซ็นไทล์ที่ 15 และ speechLevel = เปอร์เซ็นไทล์ที่ 70
4. ช่วงที่ต่ำกว่า threshold ติดกันนานกว่า 0.35 วิ นับเป็น “ช่วงเงียบ”

**ผลลัพธ์:** `silences[]` (เวลาต้นฉบับ), waveform 50 จุดต่อวินาที, loudness และ noise floor ทำงานทันทีหลัง import และนำไปใช้ทั้ง waveform บน timeline, ส่งให้ LLM1.5 ตัดสิน และให้โหมดจำลองใช้ตัด

### 7.1 LLM1 — Refine (`/api/ai/refine`)
**Input:** คำสั่งผู้ใช้ + บริบทโปรเจกต์ (รายการวิดีโอต้นฉบับ ความยาว อัตราส่วน main track ปัจจุบัน คลิปที่ผู้ใช้ใส่เอง และบรีฟเดิมถ้าเป็นคำสั่งต่อเนื่อง)
**เครื่องมือ:** `google_search` ใช้หาข้อมูลสินค้าและเทรนด์ เช่น โน้ตกลิ่นน้ำหอม (ปิดได้ด้วย `AI_DISABLE_SEARCH=1`)
**Output:** `CreativeBrief` (JSON schema บังคับ)

ตัวอย่าง (สำหรับคำสั่ง “ตัดต่อคลิปรีวิวน้ำหอมอันนี้ให้ดูน่าสนใจหน่อยสำหรับกลุ่มคนวัยรุ่นที่ชอบน้ำหอม”):
```json
{
  "refinedPrompt": "ตัดคลิปรีวิวน้ำหอม 9:16 สำหรับ TikTok กลุ่มวัยรุ่น 16–24 ที่ชอบน้ำหอม เปิดด้วยฮุกเรื่องความติดทนใน 3 วิแรก ตัดช่วงเงียบและคำเติมแบบเข้ม แต่เก็บช่วงที่โชว์ขวดไว้ ใส่ซับตัวใหญ่เน้นคำ (ซิตรัส, ติดทน) SFX วิบวับตอนฉีด เพลงป๊อปพลังสูง ปิดด้วย CTA กดตะกร้า",
  "contentType": "product-review",
  "product": { "name": "น้ำหอม", "category": "น้ำหอม", "keyBenefits": ["กลิ่นซิตรัสสดชื่น", "ติดทน"], "price": "", "promo": "" },
  "audience": "วัยรุ่น 16–24 ปี ชอบลองกลิ่นใหม่ ดูคลิปเร็ว ชอบมุก",
  "platform": "tiktok", "aspectRatio": "9:16", "tone": "สนุก เป็นกันเอง เหมือนเพื่อนป้ายยา",
  "stylePreset": "teen-fast",
  "pacing": { "targetDurationSec": 30, "cutAggressiveness": "high", "minSilenceToCutSec": 0.35, "removeFillers": true, "retakes": "keep-last" },
  "hook": { "strategy": "เปิดด้วยผลลัพธ์/คำถามท้าทาย", "titleIdeas": ["หอมติดทน 8 ชม. จริงดิ?!", "กลิ่นนี้ใครได้กลิ่นต้องถาม"] },
  "captions": { "enabled": true, "preset": "caption-bold-yellow", "highlightKeywords": ["ซิตรัส", "ติดทน"], "maxCharsPerLine": 18 },
  "overlays": { "titlePreset": "title-tiktok", "showPrice": true, "cta": "กดตะกร้าเลย 🛒" },
  "audio": { "music": "upbeat-pop", "musicVolume": 0.2, "sfxDensity": "high" },
  "visual": { "filterPreset": "warm", "zoomFrequency": "high", "transitions": "energetic" },
  "compliance": { "disclosure": false, "riskyClaimsToAvoid": ["ติดทน 24 ชม.", "100%"] },
  "assumptions": ["ไม่ได้ระบุยี่ห้อ ใช้คำว่า น้ำหอม", "ตั้งเป้า 30 วิตามความยาวที่ได้ผลบน TikTok Shop"]
}
```

### 7.2 LLM1.5 — วิเคราะห์ทีละ chunk (`/api/ai/upload` + `/api/ai/analyze`)
**การหั่น chunk โดยไม่ต้องตัดไฟล์จริง**
1. อัปโหลดไฟล์ไป Gemini Files API **ครั้งเดียวต่อไฟล์** แล้ว cache `{uri, mimeType}` ใน localStorage นาน 46 ชม. (ไฟล์อยู่บน Gemini 48 ชม.)
2. คำนวณหน้าต่างละ 120 วิ ซ้อนกัน 1.5 วิ (`chunkWindows`) เช่น คลิป 10 นาที = 5 chunk
3. แต่ละ chunk ส่ง video content ที่ชี้ไปยังไฟล์เดิม แต่กำหนดช่วงด้วย offset:
   ```ts
   { type: "video", uri, mime_type, resolution: "low",
     processing: { type: "static", start_offset: "120.00s", end_offset: "241.50s", fps: 1 } }
   ```
   ไม่ต้อง re-encode ไม่ต้องใช้ ffmpeg และทุก chunk ใช้ไฟล์เดียวกัน
4. เรียก**พร้อมกัน 4 chunk** (`pool(jobs, 4, …)`) แล้วอัปเดตความคืบหน้าทีละ chunk ในแชท
5. แนบช่วงเงียบจาก signal pass ที่อยู่ในหน้าต่างนั้นไปให้ตัดสิน

**Output ต่อ chunk (`ChunkAnalysis`) ใช้เวลา “วินาทีของไฟล์ต้นฉบับ” แบบ absolute**
```json
{
  "summary": "ผู้พูดทักทาย แนะนำน้ำหอม ฉีดทดสอบ บรรยายกลิ่นซิตรัส โชว์ขวด บอกราคา",
  "transcript": [
    { "start": 0.2, "end": 3.1, "text": "สวัสดีค่ะ วันนี้จะมารีวิวน้ำหอมขวดนี้ให้ดูกันค่ะ" },
    { "start": 6.4, "end": 10.9, "text": "กลิ่นแรกคือสดชื่นมาก เป็นซิตรัส หอมติดทนแปดชั่วโมง" }
  ],
  "scenes": [
    { "start": 0, "end": 11, "description": "พูดหน้ากล้อง", "shot": "talking-head", "productVisible": true, "faceRegion": "top" },
    { "start": 13.5, "end": 16.2, "description": "หมุนขวดโชว์ใกล้ ๆ", "shot": "product-closeup", "productVisible": true, "faceRegion": "none" }
  ],
  "silenceReview": [
    { "start": 3.2, "end": 5.0, "verdict": "cut", "reason": "เงียบเปล่า คิดคำพูด" },
    { "start": 13.5, "end": 16.1, "verdict": "keep", "reason": "เงียบแต่กำลังหมุนโชว์ขวด — ภาพสำคัญ" }
  ],
  "fillers": [{ "start": 5.1, "end": 5.5, "text": "เอ่อ" }],
  "retakes": [],
  "highlights": [{ "start": 6.4, "end": 10.9, "why": "บอกจุดเด่นกลิ่น+ความติดทน", "score": 9, "hook": true }],
  "claims": [{ "start": 9.0, "end": 10.9, "text": "หอมติดทนแปดชั่วโมง", "risk": "medium", "note": "ควรใส่ 'จากการใช้ของเรา' ถ้าขึ้นจอ" }]
}
```
นี่คือส่วนที่ตอบโจทย์ตัวอย่างของผู้ใช้โดยตรง: “ช่วง 3:12–3:36 เงียบจริงแต่เขากำลังโชว์ขวดน้ำหอม” → `verdict: "keep"`

**การรวมผล (`merge.ts`)**
- `normalizeChunk`: ถ้าโมเดลตอบเวลาแบบสัมพัทธ์ (ทุกค่า ≤ ความยาว chunk แต่หน้าต่างเริ่มหลังวินาทีที่ 1) ให้บวก offset ของ chunk แล้ว clamp เข้าหน้าต่าง
- `dedupe`: ลบประโยคที่ซ้ำกันในช่วงที่ chunk ซ้อนกัน
- รวมทุก chunk เป็น `AssetUnderstanding` ต่อไฟล์ (เพิ่ม `signalSilences` และสถานะของแต่ละ chunk) แล้วรวมทุกไฟล์เป็น `VideoUnderstanding = AssetUnderstanding[]`
- ถ้า chunk ใด fail ก็ยังไปต่อได้ (บันทึกเป็นคำเตือน) ระบบหยุดเฉพาะเมื่อทุก chunk fail

### 7.3 LLM2 — Plan (`/api/ai/plan`)
**Input:** บรีฟ, VideoUnderstanding (ปัดทศนิยม 2 ตำแหน่งเพื่อประหยัด token), บริบทโปรเจกต์ และคำขอล่าสุด (ถ้าเป็นคำสั่งต่อเนื่อง)
**System prompt:** มี**คู่มือเครื่องมือ** (`toolCatalog()`) ที่สร้างจากพรีเซ็ตและคลังเสียงจริงในโค้ด AI จึงเลือกได้เฉพาะของที่มีอยู่จริง และมีความรู้แพลตฟอร์ม (ฮุก เซฟโซน จังหวะ ป้ายยา Lemon8 คำเคลม)
**Output:** `EditScript` ฉบับร่าง โดยมี `why` อธิบายทุกขั้น

```json
{
  "version": 1,
  "summary": "ยกประโยค 'หอมติดทน' มาเป็นฮุก ตัดเงียบ/เอ่อ เก็บช็อตโชว์ขวด ซับเหลืองเน้นคำ เพลงป๊อป CTA กดตะกร้า",
  "aspectRatio": "9:16", "filterPreset": "warm", "sourceVolume": 1,
  "segments": [
    { "assetId": "ast_x", "from": 6.35, "to": 10.95, "speed": 1.1, "transition": "none", "why": "ฮุก: จุดเด่นกลิ่น+ติดทน" },
    { "assetId": "ast_x", "from": 0.15, "to": 3.15, "speed": 1.1, "transition": "whip", "why": "แนะนำตัวสั้น ๆ" },
    { "assetId": "ast_x", "from": 13.4, "to": 16.2, "speed": 1.0, "transition": "zoom", "why": "เงียบแต่โชว์ขวด — เก็บไว้" },
    { "assetId": "ast_x", "from": 17.6, "to": 22.4, "speed": 1.1, "transition": "none", "why": "ราคา + CTA" }
  ],
  "ops": [
    { "tool": "text", "timeRef": "timeline", "start": 0, "end": 2.8, "text": "หอมติดทน 8 ชม. จริงดิ?!", "preset": "title-tiktok", "position": "top", "highlights": ["8 ชม."], "animationIn": "pop", "why": "ฮุก 3 วิแรก", "assetId": "" },
    { "tool": "captions", "timeRef": "source", "assetId": "ast_x", "start": 0, "end": 24.5, "preset": "caption-bold-yellow", "highlights": ["ซิตรัส", "ติดทน"], "maxCharsPerLine": 18, "why": "ซับทั้งคลิป" },
    { "tool": "sfx", "timeRef": "source", "assetId": "ast_x", "start": 13.5, "end": 14.5, "soundId": "sparkle", "volume": 0.7, "why": "วิบวับตอนโชว์ขวด" },
    { "tool": "zoom", "timeRef": "source", "assetId": "ast_x", "start": 8.8, "end": 10.9, "scale": 1.2, "focusX": 50, "focusY": 40, "why": "เน้นคำว่าติดทน" },
    { "tool": "music", "timeRef": "timeline", "start": 0, "end": 999, "soundId": "upbeat-pop", "volume": 0.2, "duck": true, "why": "เพลงพลังสูงตามสไตล์วัยรุ่น", "assetId": "" },
    { "tool": "text", "timeRef": "end", "start": 3, "end": 0, "text": "กดตะกร้าเลย 🛒", "preset": "cta-basket", "position": "bottom", "animationIn": "slide-up", "why": "CTA ปิดท้าย", "assetId": "" }
  ]
}
```

**กติกาเรื่องเวลา (timeRef)**
| timeRef | ความหมาย | ใช้กับ |
|---|---|---|
| `source` | วินาทีของไฟล์ต้นฉบับ `assetId` | สิ่งที่ผูกกับเหตุการณ์ในคลิป เช่น SFX ตอนฉีด ซูมตอนพูดคำเน้น ซับ |
| `timeline` | วินาทีของคลิปที่ตัดเสร็จแล้ว | ฮุกที่ 0–3 วิ และเพลงทั้งคลิป |
| `end` | วินาที “ก่อนจบ” (`start` = กี่วิก่อนจบ, `end` = 0) | CTA หรือป้ายท้ายคลิป |

LLM ไม่ต้องคำนวณเองว่าหลังตัดแล้วเวลาจะเลื่อนไปเท่าไร เพราะ compiler เป็นคนแปลงให้ ซึ่งลดความผิดพลาดของ LLM ได้มาก

### 7.4 LLM3 — Review (`/api/ai/review`)
LLM3 รับบรีฟ บันทึกวิดีโอ และแผนฉบับร่าง แล้วตรวจตามเช็กลิสต์ 8 ข้อ:
1. ความถูกต้องทางเทคนิค: `from < to`, อยู่ในความยาวไฟล์, id, preset, font และ sound มีจริง
2. ไม่ตัดกลางประโยค, ช่วง `keep` ต้องไม่ถูกตัด, ช่วง `cut` ต้องถูกตัด
3. ฮุกอยู่ใน 3 วิแรกและตรงบรีฟ
4. ความยาวรวมใกล้ `targetDurationSec` (±15%)
5. ข้อความอยู่ในเซฟโซน ไม่ทับซับหรือหน้า อ่านทัน และไม่มีคำเคลมเกินจริง (ถ้าเสี่ยงให้เขียนใหม่เป็น “ช่วยให้…”)
6. ถ้า `compliance.disclosure` เป็นจริง ต้องมี #โฆษณา หรือ “ได้รับการสนับสนุน”
7. SFX ไม่ถี่เกินสไตล์และไม่ซ้อนกัน, ระดับเสียงเพลงเหมาะกับเสียงพูด
8. สไตล์ข้อความ ฟอนต์ และสีไปทางเดียวกัน

ผลคือ EditScript ฉบับสุดท้ายพร้อม `review: { issues, fixes, warnings }` ซึ่ง `warnings` จะแสดงให้ผู้ใช้เห็นในแชท

### 7.5 Validator + Repair loop (`validateScript`)
Validator เป็นโค้ด deterministic ที่ทำงานสองแบบ:
- **แก้ให้เองเมื่อปลอดภัย:** clamp ช่วงเวลาและค่าตัวเลข, preset ที่ไม่รู้จักใช้ค่าเริ่มต้นแทน, font หรือ animation ที่ไม่มีถูกตัดทิ้ง, `end < start` สลับให้
- **คืน error เมื่อแก้เองไม่ได้:** ไม่มี asset, soundId ไม่อยู่ในคลัง, ช่วงสั้นกว่า 0.15 วิ, ไม่มี segment เลย ฯลฯ

ถ้ามี error ระบบส่งรายการ error กลับไปให้ LLM3 แก้ **1 รอบ** (แนวคิดเดียวกับ ActionValidator ของ OpenReel) ถ้ายังผิดอีก op ที่ผิดจะถูกทิ้งและแจ้งเป็นคำเตือน

### 7.6 Compiler (`compileScript`) — จาก JSON เป็นไทม์ไลน์
1. ลบคลิปที่ AI เคยใส่ไว้ (`aiNote`) และคลิปบน main track ทิ้ง ส่วนคลิปที่ผู้ใช้ใส่เองยังอยู่
2. สร้าง video clip ตาม `segments` ต่อกันบน main track พร้อมใส่ speed, ฟิลเตอร์, transition, volume และ `aiNote = why`
3. สร้างตารางแปลงเวลา `{assetId, from, to, tlStart, speed}`:
   - `range(asset, s, e)` แปลงช่วงต้นฉบับเป็นช่วงบนไทม์ไลน์ ส่วนที่ถูกตัดจะหายไป และชิ้นที่ติดกันจะรวมเป็นชิ้นเดียว
   - ถ้าจุดยึดของ op ถูกตัดทิ้ง จะ snap ไปยังจุดที่ยังอยู่ที่ใกล้ที่สุด ถ้าไม่มีจะข้ามแล้วแจ้งเตือน
4. **ซับสร้างจาก transcript ไม่ใช่ให้ LLM พิมพ์ใหม่:** แต่ละประโยคถูกแบ่งเป็นท่อนละไม่เกิน `maxCharsPerLine` ตามขอบคำไทย (`Intl.Segmenter`) เวลาแบ่งตามสัดส่วนจำนวนตัวอักษร แล้ว map ผ่านตารางแปลงเวลา ประโยคที่ถูกตัดทิ้งจะไม่มีซับโดยอัตโนมัติ และคำที่ต้องเน้นจะถูกใส่สีให้
5. text → ใช้ preset แล้วทับด้วยค่าที่ AI ระบุ (font/size/color/background/ตำแหน่ง) และ clamp ตำแหน่งให้อยู่ในเซฟโซน ระยะแสดงขั้นต่ำ = 1.2 วิ + 0.25 วิต่อคำ
6. sfx/music → สร้าง asset จากคลัง; เพลงจะ loop, ลดเสียงอัตโนมัติตอนมีเสียงพูด และ fade in/out
7. zoom → ใส่ keyframe แบบ punch-in (ramp ไม่เกิน 0.18 วิ) ลงในคลิป main ที่อยู่ในช่วงนั้น
8. sticker / effect → สร้างคลิปในแทร็กของตัวเอง (`findTrackFor` สร้างแทร็กใหม่เมื่อเวลาชนกัน)
9. `commit()` เพียงครั้งเดียว จึงกด Undo ครั้งเดียวกลับไปสภาพก่อน AI ได้

### 7.7 คำสั่งต่อเนื่อง (follow-up)
- ถ้าวิดีโอต้นฉบับยังเป็นชุดเดิม ระบบเก็บ `brief` และ `understanding` ไว้ในหน่วยความจำ ทำให้คำสั่งรอบถัดไปอย่าง “ขอสั้นลงเหลือ 30 วิ” หรือ “ซับใหญ่ขึ้น” **ไม่ต้องอัปโหลดหรือวิเคราะห์ใหม่** (ประหยัดเวลาและเงินที่สุด)
- LLM1 ได้บรีฟเดิมไปเป็นบริบท ส่วน LLM2 ได้คำสั่งล่าสุดในช่อง `request`
- ปุ่ม “เริ่มแชทใหม่” ล้างหน่วยความจำนี้

### 7.8 โหมดจำลอง (ไม่มี API key)
`local-planner.ts` สร้าง CreativeBrief จากคีย์เวิร์ด (หมวดสินค้า, วัยรุ่น, ขายของ, Lemon8, จริงใจ, หรู, ความยาวเป้าหมาย) แล้วสร้าง EditScript จากช่วงเงียบของ signal pass ประกอบด้วยฮุก, เพลงตามอารมณ์, SFX ตามความถี่, ซูมตามสไตล์, ✨ สำหรับบิวตี้ และ CTA จากนั้นใช้ validator และ compiler ตัวเดียวกับโหมด Gemini ซับยังทำไม่ได้ในโหมดนี้เพราะต้องถอดเสียงด้วย Gemini

### 7.9 หน้าแรกแบบง่าย — Quick flow (`src/components/quick/QuickStudio.tsx`)

**ปัญหาที่แก้:** ผู้ใช้กลุ่มใหญ่ (แม่ค้าออนไลน์, KOC มือใหม่, เจ้าของแบรนด์เล็ก) เห็นไทม์ไลน์หลายแทร็กแล้ว “ตั้งกำแพง” ทันที เขาไม่ได้อยากตัดต่อ แต่อยากได้คลิปไปโพสต์ หน้าแรกจึงเป็นเครื่องมือเลย ไม่ใช่หน้าโฆษณา

| พฤติกรรม / pain ของผู้ใช้ | สิ่งที่ออกแบบให้ |
|---|---|
| เปิดจากมือถือ อัปจากคลังรูป | ช่องอัปใหญ่ แตะเดียว เลือกได้หลายคลิป (เรียงตามลำดับ) แสดงภาพปกและความยาวรวม |
| ไม่รู้จะสั่ง AI ยังไง | ตัวอย่างคำสั่งกดใช้ได้ + ชิป “สไตล์” (ให้ AI เลือกเอง / วัยรุ่นเร็วปัง / TikTok Shop / บิวตี้ / รีวิวจริงใจ / Lemon8) + เลือกแพลตฟอร์ม (9:16 หรือ 3:4) และความยาว |
| ศัพท์เทคนิคทำให้กลัว | ขั้นตอนใช้ภาษาคน: “ฟังเสียง หาช่วงเงียบ” “ดูคลิปทีละช่วง ถอดเสียงพูด” “ตรวจงาน + เช็กคำต้องห้าม” — แท็ก LLM1/LLM2 ซ่อนไว้ใน Editor เท่านั้น |
| รอแล้วไม่รู้ว่าค้างไหม | หน้าจอทำงานเต็มจอ มีภาพคลิปพร้อมแอนิเมชันสแกน, แถบความคืบหน้ารวม (AI 85% + เรนเดอร์ 15%), เวลาที่ผ่านไป, รายการขั้นตอนพร้อมรายละเอียด และปุ่มยกเลิก |
| กลัว AI ทำอะไรไม่รู้ | หน้าผลลัพธ์บอกเป็นข้อ ๆ ว่า AI ทำอะไร (“ตัดช่วงไม่จำเป็นออก 9.7 วิ”, “ซับ 10 บรรทัด”…) และคำเตือนคำเคลมเสี่ยง/การเปิดเผยโฆษณา |
| อยากโพสต์ทันที | วิดีโอเล่นได้เลย + ปุ่มดาวน์โหลด MP4 1080×1920 ไม่มีลายน้ำ |
| อยากแก้นิดเดียวโดยไม่เข้า Editor | กล่อง “อยากแก้ตรงไหน บอก AI ได้เลย” + ชิปคำแก้ยอดนิยม → แก้แล้วเรนเดอร์ใหม่ในหน้าเดิม |
| คนที่อยากคุมเอง | ปุ่ม “แก้ไขละเอียดใน Editor” — โปรเจกต์, ประวัติ Undo, แชท และความจำการวิเคราะห์ตามไปครบ |
| ปิดแท็บผิดแล้วงานหาย | เตือนก่อนปิดหน้าขณะทำงาน (beforeunload) และบันทึกโปรเจกต์อัตโนมัติ |

โฟลว์: `replaceProject` (9:16 หรือ 3:4) → `importFiles` → `sendToAI` (store แชทกลาง `useAIChat` ที่ Editor ใช้ร่วม) → `exportProject` ในเบราว์เซอร์ → object URL ให้เล่น/ดาวน์โหลด

### 7.10 แชทสั่งแก้เฉพาะจุด — revise / patch (`/api/ai/revise`, `src/lib/ai/revise.ts`)

ทุกข้อความในแชทผ่าน `runAIRequest()`:
- ยังไม่มีงานจาก AI → pipeline เต็ม (§7.0–7.6)
- มีงานจาก AI แล้ว → ส่ง **ไทม์ไลน์ปัจจุบันแบบย่อ** (`timelineContext`: ทุกคลิปพร้อม id, เวลา, ข้อความ, ฟอนต์, ขนาด, ตำแหน่ง %, role, เสียง ฯลฯ + selection + playhead) ให้โมเดล revise (thinking low)
  - `action: "patch"` → ได้รายการ patch (`update` / `delete` / `add` / `cut` / `global`) แล้ว `applyPatches()` แก้แบบ deterministic เป็น Undo 1 ครั้ง
  - `action: "replan"` → งานใหญ่ เช่น “ขอสั้นลงเหลือ 30 วิ” จะวางแผนใหม่โดยใช้ผลวิเคราะห์เดิม (ไม่ต้องอัปโหลด/วิเคราะห์ซ้ำ)

**บทเรียนจากการทดสอบจริงที่ทำให้ต้องออกแบบ patch ใหม่:**
1. รอบแรกใช้ schema แบบแบน (~30 ฟิลด์ optional) โมเดลกรอกค่าเกือบทุกฟิลด์ เช่น `animationOut: "none"`, `strokeWidth: 11`, `filterPreset: "bright"` ทำให้ของที่ผู้ใช้ไม่ได้ขอเปลี่ยนตามไปด้วย (ทดสอบแล้วเส้นขอบ 14→11 และแอนิเมชันออก fade→none)
2. โมเดลตอบว่า “ย้ายมากลางจอแล้ว” แต่ไม่มีค่า `y` เพราะ structured output เขียน property ตามลำดับใน schema เมื่อเขียน `size` ไปแล้วจึงย้อนกลับไปเขียน `x`/`y` (ซึ่งอยู่ก่อน) ไม่ได้
3. **แก้โดย** ให้ patch บอกการเปลี่ยนเป็นรายการ `set: [{field, value}]` ลำดับไหนก็ได้ ใส่เฉพาะที่เปลี่ยน → `normalizePatch()` แปลงเป็นค่าจริง (ตัวเลข/สี/true-false/รายการ) และ**ไม่สนใจทุกอย่างที่อยู่นอก `set`**
4. ตาข่ายอีกชั้น: `patchProblems()` ตรวจว่า set ว่าง, value ว่าง หรือผู้ใช้ขอ “ขยับ/ย้าย/กลางจอ” แต่ไม่มี x/y → ให้โมเดลซ่อม 1 รอบพร้อมบอกปัญหา
ผลหลังแก้: `{"set":[{"field":"size","value":"64"},{"field":"y","value":"50"}]}` — เปลี่ยนเฉพาะเฮดไลน์ “น้ำหอมคุณภาพ” (ไม่แตะซับที่มีคำเดียวกัน) ใช้เวลา 9 วิ

### 7.11 ความทนทานเมื่อ Gemini ไม่ว่าง (`runJson` ใน `gemini.server.ts` + `runAIEdit`)
ระหว่างทดสอบ (8–9 ธ.ค. 2026) `gemini-4-neon` ตอบ `503 … experiencing high demand` เป็นช่วง ๆ และบางช่วง Hydrogen/Flash ก็ 503 ด้วย
- SDK ตั้งค่าเริ่มต้นให้ retry 4 ครั้งตาม `retry-after` ทำให้รอ ~33 วิต่อครั้งก่อนจะรู้ว่าไม่ว่าง → ตั้ง `maxRetries: 0` เพราะ 503 ตอบกลับใน <1 วิ แล้วให้ `runJson` จัดการเอง
- **สายโมเดลสำรอง:** โมเดลของขั้น → `GEMINI_FALLBACK_MODEL` (ค่าเริ่มต้น `gemini-4-hydrogen,gemini-3.5-flash,gemini-3.5-flash-lite`) รุ่นที่ 503/429/timeout จะถูกพัก 3 นาที (ขั้นถัดไปไม่ต้องรอรุ่นนั้นอีก) ถ้าไม่ว่างทั้งสาย รอ 2.5 วิแล้วลองอีกรอบ
- **งบเวลาต่อขั้น** (`budgetMs` ต่ำกว่า `maxDuration` ของ route): refine/revise 105 วิ, analyze/plan/review 270 วิ — แต่ละการเรียกได้ `timeout_ms` เท่าที่เหลือ ไม่มีการค้างนาน 3–4 นาทีอีก
- **ระดับไคลเอนต์ (`runAIEdit`)**: ขั้นไหนล้มก็ไม่ทิ้งผู้ใช้ — refine ล้ม → `localBrief`, analyze ล้มทุกช่วง/อัปโหลดไม่ได้ → ข้ามการดูภาพ, plan ล้ม → `localPlan` (ตัดตามช่วงเงียบ), review ล้ม → ใช้ร่างจาก LLM2 ผ่าน validator. ผลลัพธ์มี `fallbacks` + `fallbackReasons` และหน้าผลลัพธ์แสดงกล่องแจ้ง “ใช้ระบบสำรองตัดให้ก่อน” พร้อมปุ่ม “ให้ AI ตัดใหม่เต็มรูปแบบ” (ผลแบบสำรองจะไม่ถูกเก็บเป็นความจำการวิเคราะห์). ข้อยกเว้นคือ error ที่ระบบสำรองช่วยไม่ได้ (`stopsRun`): กดยกเลิก, ยังไม่เข้าสู่ระบบ/เซสชันหมด (401 `code: "signin"`) และใช้ครบโควตาวันนี้ (429 `code: "quota"`) ทั้งสามหยุดงานทันทีและบอกเหตุผลจริง แทนที่จะส่งคลิปแบบสำรองที่ด้อยกว่า

### 7.12 คิวงาน AI (Upstash Workflow, `src/lib/api/ai.ts`)
ทุกขั้นเรียกผ่าน `runAI(kind, body)` ที่เดียว (pipeline-client และ TemplateMaker)
- ถ้า `GET /v1/ai/status` บอก `queue: true` → ส่ง `POST /v1/ai/jobs` ได้เลขงานกลับทันที แล้วถาม `GET /v1/ai/jobs/:id` ทุก 0.8–3 วิจนเสร็จ ระหว่างนั้นไม่มี request ไหนค้างรอ Gemini เพราะ QStash เป็นคนเรียก Gemini และรอคำตอบเอง (`context.call`) ฝั่ง backend ไม่มี function รันอยู่
- กดยกเลิก → `DELETE /v1/ai/jobs/:id` หยุดงาน ไม่เสียโทเคน Gemini ต่อ
- งานที่ค้าง `queued` เกิน 45 วิ (QStash ส่งงานมาไม่ถึง เช่น signing key ผิด) → ยกเลิกงานแล้วเรียกตรงแทน และข้ามคิวไป 5 นาที ไม่ต้องรอซ้ำทุกขั้น
- คิวปิด, QStash ไม่รับงาน (503) หรือข้อมูลใหญ่เกินคิว (413, เกิน `queueMaxBytes`) → เรียก `POST /v1/ai/<stage>` ตรงแบบเดิม ผลลัพธ์และ error หน้าตาเหมือนกัน ส่วนอื่นของ pipeline ไม่ต้องรู้ว่าวิ่งแบบไหน
- คลิปเกิน 4 MB: อัปโหลดเข้า Blob ก่อน แล้วส่งงาน `upload` ให้ backend ย้ายจาก Blob เข้า Gemini จากนั้นถาม `/v1/ai/files/:id` จนไฟล์ ACTIVE เหมือนเดิม

### 7.13 ภาพประกอบ — image tool (`src/lib/ai/images.ts`, backend `POST /v1/ai/image`)
LLM วางแผนใส่ภาพประกอบเป็น op `tool: "image"` เหมือนเครื่องมืออื่น (เช่น พูดถึงราสป์เบอร์รี ก็ขึ้นภาพราสป์เบอร์รีข้างข้อความ) ภาพจริงมาจากขั้น "หาภาพประกอบ" หลัง review
- **ใครตัดสินว่าใส่ภาพไหม**: โหมด "Edity คิดและตัดคลิปให้" ขั้นคำถามมีคำถามตายตัวเรื่องภาพ (backend `illustrationQuestions` ใน `stages.ts`) ต่อท้ายคำถามที่ LLM ออกแบบ (LLM เหลือได้ 3 ข้อเมื่อมีคำถามภาพ):
  - `q_illustrations` แนวภาพ หรือ "ไม่ใส่" — ทุกตัวเลือกมี**ภาพตัวอย่าง** (สตรอว์เบอร์รีลูกเดียวกันทุกแนว ให้เทียบกันได้) และภาพตัวอย่างเปลี่ยนตามคำตอบข้อแหล่งภาพ (`previewFrom` + `option.previews`) Gemini กับ OpenAI วาดออกมาไม่เหมือนกัน ผู้ใช้เห็นก่อนเลือก · แนะนำ "ภาพจริงไดคัท" ถ้าคำสั่งพูดถึงภาพประกอบ ไม่งั้นแนะนำ "ไม่ใส่"
  - `q_illustration_source` ใครหาภาพ: Gemini / OpenAI / คลังภาพฟรี (มีเฉพาะเมื่อเปิด AI วาดภาพ และแสดงเฉพาะ provider ที่เซิร์ฟเวอร์มีคีย์) เลือกคลังภาพฟรีแล้วแนว 3D/สีน้ำ/ไอคอน/ไดคัทหายไป (`option.showWhen`) เพราะคลังมีแค่ภาพถ่ายกับภาพวาด
  - `q_illustration_density` ความถี่ เหมือนคำถามเสียงเอฟเฟกต์: นาน ๆ ที (few, 2–3 ภาพ) / พอดี ๆ (some, ราว 1 ภาพต่อ 10 วิ ไม่เกิน 8) / ทุกครั้งที่พูดถึง (many, ไม่เกิน 12)
  - สองข้อหลังซ่อนเมื่อตอบ "ไม่ใส่" (`question.showWhen`) ข้อที่ซ่อนไม่ถูกส่ง · คำตอบแปลงเป็น `preferences.illustrations` และตัวเลือกภาพของรอบนี้ (`imageOptionsFromAnswer`) ตรง ๆ ไม่ผ่าน LLM
  - ภาพตัวอย่างอยู่ที่ `public/illustrations/{gemini|openai|library}-{look}.webp` (320px) สร้างจาก `POST /v1/ai/image` จริง ส่วนของคลังเป็นภาพ CC0 จึงไม่ต้องใส่เครดิต · `lookSample(source, look)` ใน contracts ชี้ไฟล์
- โหมดคลิปต้นแบบอ่านจาก `StyleDNA.illustrations` (ใช้ไหม แนวภาพ กรอบ ความถี่ ค้างกี่วิ) และคำสั่งที่พิมพ์เพิ่ม
- **op**: `imageQuery` (คำค้นภาษาอังกฤษ สำหรับคลังภาพฟรี), `imagePrompt` (คำบรรยายให้ AI วาด เฉพาะเมื่อเปิด AI วาดภาพ), `imageSubject`, `imageLook` (photo-cutout, realistic, cartoon, painting, 3d, flat-icon), `frame` (outline, shadow, torn, circle, polaroid), `motion`, `scale` (สัดส่วนความกว้างเฟรม), `position`/`x`/`y`, `animationIn/Out`
- **ขั้น images (เบราว์เซอร์)**: ทีละ 3 ภาพ สูงสุด 12 ภาพต่อการตัด (AI วาดได้ไม่เกิน 8) คำค้นซ้ำใช้ภาพเดียวกัน · เปิด AI วาดภาพ + มี `imagePrompt` → `{mode:"generate"}` ถ้าวาดไม่ได้ (ไม่มีคีย์ โดนบล็อก โมเดลเต็ม) ตกไปค้นภาพฟรีแทน · ไม่งั้น `{mode:"search"}` · ภาพที่ได้ย่อเหลือ ≤1024px เข้ารหัส WebP เก็บใน IndexedDB เหมือนไฟล์อัปโหลด พร้อม `credit` แล้วใส่ `imageAssetId` ให้ op · ภาพที่หาไม่ได้ข้ามไปพร้อมคำเตือน คลิปยังตัดได้
- **ค้นภาพฟรี (backend)**: คำค้นภาษาไทยแปลเป็นอังกฤษ 1–3 คำก่อน (Gemini รุ่นเร็ว thinking ต่ำ) · Openverse ถามสองหน้าแยกกัน (CC0/Public Domain กับ CC BY — ไม่เอา NC/ND/SA) เพราะถ้ารวมกัน ภาพ Flickr อย่าง "Strawberry Fair" ดันภาพสตรอว์เบอร์รีจริงตกหน้า · ให้คะแนนตามคำค้นที่ตรงกับชื่อภาพและแท็ก บวกถ้าคำหลักของชื่อภาพคือสิ่งที่ค้น ("Fresh Lychees") ลบถ้าเป็นอย่างอื่น ("Lychee Martini", "Rose garden") ถ้าไม่มีภาพที่ตรงจริงไป Wikimedia Commons (แนวภาพถ่ายตัดภาพวาด/ภาพพิมพ์ออก) สุดท้ายถ้ายังไม่เจอ ไม่ยอมเอาภาพที่แค่ชื่อพ้อง (ไม่มีภาพดีกว่าภาพผิด) · ดาวน์โหลดเฉพาะ https ที่ไม่ใช่ IP/localhost ไม่เกิน 8 MB · หน้า Studio แสดง "ที่มาของภาพประกอบ" พร้อมปุ่มคัดลอกเครดิต และข้อความว่า Openverse ไม่ได้รับรอง Edity (เงื่อนไขการใช้ Openverse)
- **AI วาดภาพ (backend)**: ค่าเริ่มต้นปิด เปิดได้ที่สวิตช์ "ให้ AI วาดภาพประกอบได้" เลือก Gemini หรือ OpenAI (OpenAI กดไม่ได้ถ้าเซิร์ฟเวอร์ไม่มี `OPENAI_API_KEY`)
  - Gemini: `gemini-nano-banana-3` (`GEMINI_IMAGE_MODEL`) ขอพื้นหลังโปร่งใสได้ตรง ๆ, สำรองด้วย `gemini-3.1-flash-lite-image` ที่ขอพื้นขาวแล้วเบราว์เซอร์ลบพื้นขาวที่ติดขอบภาพออกเอง · ประมาณ 10 วิ/ภาพ
  - OpenAI: `gpt-image-2.6-flare` (`OPENAI_IMAGE_MODEL`), `quality` จาก `OPENAI_IMAGE_QUALITY` (low/medium), `background: transparent`, ส่ง `safety_identifier` เป็นแฮชของ user id · ประมาณ 6–10 วิ/ภาพ
  - ไม่มีโควตาฝั่งเซิร์ฟเวอร์ตอนนี้ และ `POST /v1/ai/image` ยังไม่บังคับล็อกอิน ฝั่งเบราว์เซอร์จำกัด 8 ภาพต่อการตัด (แท็บ "ภาพ AI" ใน Editor ไม่จำกัด) — ควรเพิ่มล็อกอิน/โควตาก่อนเปิดให้คนทั่วไป
- **ตัวต่อในไทม์ไลน์**: compiler สร้าง `ImageClip` แทร็กซ้อน `fit: contain` กรอบ/การขยับเลือกตาม op → StyleDNA → แนวภาพ แก้ต่อใน Inspector ได้ (หมวด "กรอบภาพ" และ "ขยับค้าง")
- **ใน Editor (แท็บ "ภาพ AI", `src/components/editor/AIImageTab.tsx`)**: ตัวช่วยตอนตัดต่อเอง
  1. พิมพ์ว่าอยากได้ภาพอะไร (ไทยได้) หรือกดชิปคำที่อยู่บนจอตรงหัวอ่าน
  2. เลือกใครหาภาพ: คลังภาพฟรี / Gemini / OpenAI (provider ที่ไม่มีคีย์กดไม่ได้) จำค่าไว้ใน `edity:editor-image-source` แยกจากสวิตช์ของ Studio — เลือก Gemini ใน Editor ไม่ได้เปิด AI วาดภาพให้การตัดใน Studio
  3. เลือกแนวภาพจากการ์ดภาพตัวอย่างชุดเดียวกับขั้นคำถาม
  4. "วาดแล้ววางลงคลิป" → ภาพลงที่หัวอ่าน ยาว 3 วิ ล่างขวา (x 0.72, y 0.56 ไม่บังหน้าคนพูด) เด้งเข้า กรอบตามแนว (ไดคัท/การ์ตูน: ขอบขาว, ภาพถ่าย: โพลารอยด์, สีน้ำ: ขอบฉีก) แล้วเลือกคลิปไว้ให้ลากย้ายต่อ · ย้อนกลับได้ด้วย Ctrl+Z
  - เลือกภาพบนจอแล้วมีปุ่ม "แทนภาพที่เลือกอยู่" ทำภาพใหม่แทนที่เดิม (คงตำแหน่ง ขนาด การขยับ)
  - "ภาพในงานนี้" แสดงทุกภาพที่ทำ/หาไว้ในโปรเจกต์ กดเพื่อวางซ้ำ · ถ้ามีภาพจากคลังอยู่ในคลิป มีกล่องเครดิตพร้อมปุ่มคัดลอก
  - ใช้ `requestPicture` + `pictureAsset` ตัวเดียวกับขั้น images ของ pipeline

### 7.14 ตัวหนังสือที่ขยับ (render + StyleDNA)
- แอนิเมชันเข้าเพิ่ม: `word-pop` (เด้งทีละคำ), `swing`, `drop`, `blur-in` · การขยับค้างระหว่างอยู่บนจอ (`motion`): float, sway, pulse, wiggle, spin ใช้ได้กับข้อความ สติกเกอร์ และภาพประกอบ
- สไตล์ข้อความเพิ่ม: `underline` (เส้นใต้บรรทัดสุดท้าย ค่อย ๆ ลากตามตัวหนังสือ), `arc` (ข้อความบรรทัดเดียวโค้งตามวงกลม)
- ตัวอ่านคลิปต้นแบบ: ดูคลิปถี่ขึ้น (4 เฟรม/วิ ความละเอียดสูง สำหรับคลิป ≤75 วิ) และต้องจดสิ่งที่เห็นก่อน (`observations`: ข้อความอะไร เข้ายังไง ขยับค้างยังไง อยู่ตรงไหน) แล้วสรุปเป็นสไตล์ตามหน้าที่ของข้อความ (`textRoles`: headline, keyword, product-header, caption, badge, price, cta) compiler ใช้ role style นี้เป็นค่าเริ่มต้นเมื่อ op ไม่ได้ระบุเอง ข้อความจึงขยับแบบเดียวกับคลิปต้นแบบแทนที่จะแปะนิ่ง

### 7.15 บัญชีผู้ใช้ (Better Auth) + เครดิต

**เข้าสู่ระบบ** ใช้ Better Auth รันในเว็บนี้เอง (`src/lib/auth.ts`, route `/api/auth/*`) เก็บข้อมูลใน Postgres ตัวเดียวกับ backend: อีเมล + รหัสผ่าน, รหัส 6 หลักทางอีเมล (Resend) สำหรับเข้าสู่ระบบ/ยืนยันอีเมล/ตั้งรหัสผ่านใหม่/เปลี่ยนอีเมล และ Google หน้าจอมาจาก Better Auth UI (shadcn registry) ที่คัดลอกมาไว้ใน `src/components/auth` + `src/components/shadcn` แล้วปรับให้เข้าธีม ข้อความภาษาไทยอยู่ที่ `src/lib/auth/thai.ts` และ error จากเซิร์ฟเวอร์แปลเป็นไทยตาม `code` ที่ `src/lib/auth-errors.ts`

- หน้า: `/auth/sign-in`, `/auth/sign-up`, `/auth/email-otp`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email` ฯลฯ (ไฟล์ละหน้า เพื่อให้ prerender ได้และมี title ของตัวเอง) และ `/account/settings/account`, `/account/settings/security` `?redirectTo=/path` พากลับหน้าเดิมหลังเข้าสู่ระบบ (`signInHref()` ใน `src/lib/api/client.ts`); `/login` เดิม redirect มาที่ `/auth/sign-in`
- `SessionBridge` (root layout) ฟัง session ของ Better Auth แล้วส่ง `session.token` ให้ `useSession.adopt()`; token นี้คือสิ่งที่ backend รับเป็น `Authorization: Bearer …` (backend เช็กกับตาราง `auth_sessions` ทุก request) ส่วน `user` ใน store คือมุมมองของ backend: role, โปรไฟล์ครีเอเตอร์, `status`, `credits`
- ทุก route ใต้ `/v1/ai` (ยกเว้น `GET /status`) และ `POST /v1/uploads` ต้องมี token ไม่งั้นได้ 401 `code: "signin"` ส่วนเทมเพลต, Editor, ตลาดจ้างงาน ใช้ได้โดยไม่ต้องมีบัญชี

**เครดิต** แทนโควตารายวันเดิม (รายละเอียดและเหตุผลด้านราคาอยู่ที่ `edity_backend/docs/CREDITS.md`): backend คิดจาก token ที่ใช้จริงของแต่ละงาน × ราคาโมเดล × `CREDITS_PER_USD` แล้วหักจาก `users.credits` หลังงานสำเร็จเท่านั้น บัญชีใหม่ได้เครดิตฟรีครั้งเดียวเมื่อยืนยันอีเมลแล้ว `users.status`: `standard` (หักเครดิต), `trial` (ใช้ฟรี ไม่หัก), `suspended` (ใช้ AI ไม่ได้)

ฝั่งเว็บ:
- `ApiError.code`: `needsSignIn(e)` (401), `outOfCredits(e)` (402 `credits`), `aiBlocked(e)` (403 `suspended`); pipeline หยุดทั้งงานเมื่อเจอสามกรณีนี้แทนที่จะ fallback ไปตัดแบบ local
- `sendToAI` (`chat-store.ts`) ตั้ง run id หนึ่งค่าต่อหนึ่งคำสั่ง (`setRun`) ทุก call ใต้ `/v1/ai/` ส่ง header `X-Edity-Run` ทำให้ประวัติเครดิตรวมเป็นบรรทัดเดียว จบงานแล้วอ่าน `/v1/credits?run=` มาแสดง “ใช้ไป X เครดิต เหลือ Y” ใต้คำตอบ
- ก่อนเริ่มงาน: StyleDesk บอก “ใช้ราว N เครดิตต่อคลิป คุณมี M” จาก `credits.typical` ใน `/v1/ai/status`; header แสดงยอดเครดิต (หรือ “ทดลองใช้ฟรี”)
- Studio: ยังไม่เข้าสู่ระบบ → ขั้น “เข้าสู่ระบบก่อนให้ Edity ตัดคลิป” ไฟล์ที่เลือกไว้ถูกเก็บในหน่วยความจำ (`useIntake.park`) และใน IndexedDB (`src/lib/studio/park.ts`, เผื่อเข้าด้วย Google ซึ่งโหลดหน้าใหม่) แล้วเริ่มตัดต่อเองเมื่อกลับมา; เครดิตหมด/บัญชีถูกพัก → ขั้น “เครดิตหมดแล้ว” พร้อมทางไป Editor
- Editor: แท็บ “ผู้ช่วย AI” และ “ภาพ AI” แสดง `SignInNotice` เมื่อยังไม่เข้าสู่ระบบ และ `CreditsNotice` เมื่อเครดิตหมด; โปรเจกต์บันทึกในเครื่องอยู่แล้ว
- หน้าบัญชี: ส่วน “เครดิต” (ยอดคงเหลือ, ราคาโดยประมาณของงานแต่ละแบบ, ประวัติการใช้) และปุ่ม “ตั้งค่าบัญชี”

ยังไม่ได้ทำ: หน้าเติมเครดิต/ชำระเงิน (ตอนนี้เติมด้วย `select public.grant_credits(...)` ใน Supabase), อัปโหลดรูปโปรไฟล์, เข้าสู่ระบบด้วยเบอร์โทร

---

## 8. เครื่องมือทั้งหมด

### 8.1 เครื่องมือที่ AI สั่งได้ (EditScript)
| กลุ่ม | ฟิลด์ / พารามิเตอร์ | ค่าที่เลือกได้ | ใช้ทำอะไร |
|---|---|---|---|
| **global** | `aspectRatio`, `filterPreset`, `sourceVolume` | 9:16, 3:4, 1:1, 4:5, 16:9 · none, bright, warm, cool, vivid, pastel, vintage, mono, cinematic · 0–2 | ขนาดเฟรม โทนสีทั้งคลิป และระดับเสียงพูด |
| **segments** (ตัด/เรียง/ความเร็ว/ทรานสิชัน) | `assetId`, `from`, `to`, `speed`, `transition`, `why` | speed 0.5–3 · none, fade, flash, zoom, slide-left, slide-up, whip, blur, dip-black | ตัดเงียบ ตัดคำเติม ตัดเทคซ้ำ ยกช่วงพีคมาเป็นฮุก เร่งให้กระชับ |
| **text** | `text`, `preset`, `position` (top/upper/center/lower/bottom/custom+`x`,`y`%), `font`, `size`, `color`, `background`, `highlights[]`, `animationIn/Out` | preset: title-pastel, title-lime, title-tiktok, title-handwrite, title-luxury, price-tag, cta-basket, label-chip · font: noto-sans-thai, kanit, prompt, mitr, itim, sriracha, chakra-petch, pridi · animation: fade, pop, slide-up/down/left/right, zoom-in/out, typewriter, bounce, wipe | เฮดไลน์ฮุก ป้ายราคา CTA ป้าย #โฆษณา |
| **captions** | `preset`, `highlights[]`, `maxCharsPerLine`, (`captionLines[]` ถ้าต้องการกำหนดเอง) | caption-classic, caption-bold-yellow, caption-box, caption-minimal | ซับทั้งคลิปจาก transcript |
| **sfx** | `soundId`, `volume`, เวลา | ดูหัวข้อ 10 | เน้นจังหวะ ตัด เฉลย ราคา |
| **music** | `soundId`, `volume`, `duck` | upbeat-pop, chill-lofi, luxury-ambient, hype-trap | เพลงประกอบ ลดเสียงอัตโนมัติตอนพูด |
| **zoom** | `scale` (1.02–2), `focusX`, `focusY` (%) | — | punch-in เน้นคำ โชว์สินค้า |
| **sticker** | `emoji`, `size`, `x`, `position`, `animationIn` | emoji ใดก็ได้ | ✨ 🔥 👉 🛒 |
| **effect** | `effect`, `intensity` | flash, shake, zoom-pulse, vignette, blur, black-white, glow | เฉลย มุก ดราม่า |
| **image** | `imageQuery`, `imagePrompt`, `imageSubject`, `imageLook`, `frame`, `motion`, `scale`, `position` | look: photo-cutout, realistic, cartoon, painting, 3d, flat-icon · frame: outline, shadow, torn, circle, polaroid | ภาพประกอบสิ่งที่พูดถึง (หัวข้อ 7.13) |

ทุก op ต้องมี `tool`, `why`, `timeRef`, `assetId`, `start`, `end` (schema แบบ flat ทำให้ structured output เสถียรกว่า oneOf)

### 8.2 เครื่องมือที่ผู้ใช้ใช้เองใน Editor (มนุษย์และ AI ใช้ ops ชุดเดียวกัน)
| หมวด | เครื่องมือ |
|---|---|
| สื่อ | นำเข้าโดยลากวางหรือเลือกไฟล์ (วิดีโอ/เสียง/รูป), เก็บไฟล์ใน IndexedDB, thumbnail, ป้ายแสดงสถานะการวิเคราะห์เสียง |
| ไทม์ไลน์ | ลากย้าย, trim หัว/ท้าย, split ที่ playhead (S), ลบ (Del), ripple บน main track, duplicate (Ctrl+D), snap ไปที่ขอบคลิปและ playhead, ซูมไทม์ไลน์ (Ctrl+wheel / Fit), ย้ายแทร็ก, mute/hide/lock แทร็ก, waveform, หลายแทร็ก |
| ข้อความ | 12 พรีเซ็ต, แก้ข้อความ, คำที่เน้นสี, ฟอนต์ไทย 8 แบบ, ขนาด, น้ำหนัก, สี, ขอบ, พื้นหลัง (มุมมน), เงา, จัดชิด, ความกว้าง, ระยะตัวอักษร, แอนิเมชันเข้า/ออก 11 แบบ (รวม typewriter ทีละตัวอักษรไทย) |
| ซับ | ใช้สไตล์เดียวกับซับทุกบรรทัดในคลิกเดียว, ปุ่ม “ให้ AI ถอดเสียงทำซับ” |
| เสียง | คลังเพลง 4 เพลง และ SFX 15 แบบ (ฟังตัวอย่างก่อนได้), ระดับเสียง, fade in/out, mute, loop, duck อัตโนมัติ |
| ภาพ | transform (x, y, scale, rotation, opacity) ลากบนจอได้, fit cover/contain, ฉากหลังเบลอ, ฟิลเตอร์ 9 แบบ + ปรับ brightness, contrast, saturation, temperature, blur, vignette, ความเร็ว 0.25–4× |
| ทรานสิชัน / เอฟเฟกต์ / สติกเกอร์ | ทรานสิชัน 8 แบบ, เอฟเฟกต์ 7 แบบ, ซูม keyframe, สติกเกอร์ emoji |
| โปรเจกต์ | อัตราส่วน 5 แบบ, Undo/Redo (120 ขั้น), บันทึกอัตโนมัติ, เส้นเซฟโซน TikTok, Export 1080p/720p ที่ 24/30/60 fps |
| คีย์ลัด | Space เล่น/หยุด · S split · Del ลบ · Ctrl/Cmd+Z / Shift+Z · Ctrl+D · ←/→ ทีละเฟรม (Shift = 1 วิ) · Home/End · Ctrl+E export · Esc ยกเลิกการเลือก |

---

## 9. Contracts / Schemas (สรุป)
ไฟล์: `src/lib/ai/contracts.ts` ใช้ร่วมกันทั้ง client และ server และแปลงเป็น JSON Schema (`BRIEF_SCHEMA`, `CHUNK_SCHEMA`, `EDIT_SCRIPT_SCHEMA`) ส่งให้ Gemini ผ่าน `response_format`

```
CreativeBrief      = { refinedPrompt, contentType, product{}, audience, platform, aspectRatio, tone,
                       stylePreset, pacing{}, hook{}, captions{}, overlays{}, audio{}, visual{}, compliance{}, assumptions[] }
ChunkAnalysis      = { summary, transcript[], scenes[], silenceReview[], fillers[], retakes[], highlights[], claims[] }
AssetUnderstanding = ChunkAnalysis + { assetId, assetName, duration, chunks[], signalSilences[] }
EditScript         = { version:1, summary, aspectRatio, filterPreset, sourceVolume, segments[], ops[], review? }
```

---

## 10. คลังเสียง (สังเคราะห์เอง ใช้เชิงพาณิชย์ได้)
สร้างแบบ deterministic ด้วย `scripts/gen-audio.mjs` (สังเคราะห์ ไม่ได้สุ่มตัวอย่างจากเพลงของใคร)

| id | ใช้ตอน |
|---|---|
| whoosh / swoosh-up | ตัดเปลี่ยนช็อต / เฮดไลน์หรือสินค้าโผล่ |
| pop / bubble | ข้อความหรือสติกเกอร์เด้ง / สกินแคร์ ของเหลว |
| ding / sparkle | ข้อดี จุดเด่น / ผลลัพธ์ ความโกลว์ ความหรู |
| boom / riser | เฉลยหรือฮุกแรง / ก่อนเฉลย |
| click / shutter / cash | ตัวเลขเปลี่ยน / packshot / ราคา โปร |
| buzz / scratch / tung / heartbeat | อย่าทำแบบนี้ / หักมุม / มุก / ลุ้น |
| **เพลง** upbeat-pop 120 BPM · chill-lofi 85 · luxury-ambient 70 · hype-trap 140 | วัยรุ่นหรือขายของ · Lemon8 · บิวตี้หรู · ไวรัลเร็ว |

---

## 11. Style presets
| พรีเซ็ต | การตัด | ซับ / ข้อความ | SFX | เพลง | ซูม | อื่น ๆ |
|---|---|---|---|---|---|---|
| `teen-fast` วัยรุ่นเร็วปัง | เข้ม (เงียบ ≥0.35 วิ, คำเติม) speed 1.1 | ตัวใหญ่ เหลือง เน้นคำ | ถี่ | hype-trap หรือ upbeat-pop | ทุก 3–6 วิ | ทรานสิชันแรง |
| `tiktok-shop` ขายของ | ปานกลางถึงเข้ม ฮุกปัญหาหรือราคาใน 3 วิ | ป้ายราคา, CTA กดตะกร้า | ปานกลาง (cash ตอนราคา) | upbeat-pop | ตอนโชว์สินค้า | เช็กคำเคลมเข้ม |
| `honest-review` จริงใจ | เบา (เงียบ ≥1 วิ) | ซับสะอาด | น้อย | เบา | น้อย | เก็บช่วงข้อเสีย |
| `lemon8-minimal` | ช็อต 2–4 วิ, 3:4 | ลายมือหรือบาง พาสเทล | ไม่มี | chill-lofi | ไม่มี | ฟิลเตอร์พาสเทล |
| `beauty-glam` ป้ายยาบิวตี้/น้ำหอม | 1.5–2.5 วิ | เฮดไลน์หรู | sparkle ตอนโชว์ | luxury-ambient | ซูมช้าที่ขวด | โทนอุ่น ✨ |

---

## 12. Compliance และความปลอดภัย
- **คำเคลม:** LLM1.5 ทำเครื่องหมาย `claims[]` พร้อมระดับความเสี่ยง และ LLM3 **ห้ามขึ้นจอ**คำว่า “หายขาด”, “100%”, “ถาวร”, “ขาวใน 7 วัน”, “ลด 5 โลใน 3 วัน” ให้ใช้ “ช่วยให้…/ผลลัพธ์แต่ละคนต่างกัน” แทน ถ้าคำเสี่ยงอยู่ในเสียงพูด จะแจ้งเตือนผู้ใช้ใน `review.warnings` (อย. มีโทษสูงสุด 3 ปีหรือปรับ ฿30,000 [41][42])
- **การเปิดเผยโฆษณา:** เมื่อบรีฟระบุว่าเป็นงานสปอนเซอร์ ระบบใส่ `#โฆษณา` (label-chip) ในช่วงต้นคลิป (MOU สคบ. [43]) และแนะนำให้เปิด toggle ของ TikTok ซึ่งไม่ลด reach [44]
- **ลิขสิทธิ์:** ใช้เพลงและ SFX ที่สังเคราะห์เองทั้งหมด และฟอนต์ OFL ทั้งหมด
- **ข้อมูลผู้ใช้:** ไฟล์อยู่ในเครื่องผู้ใช้ จะส่งไป Gemini เฉพาะตอนสั่ง AI ใช้ `store: false` กับ interactions และไฟล์บน Gemini หมดอายุใน 48 ชม.
- **ความปลอดภัยของ prompt:** ทุก output ของ LLM ผ่าน JSON schema และ validator ก่อนแตะ state เสมอ ข้อความในวิดีโอหรือบรีฟสั่งระบบนอกขอบเขต EditScript ไม่ได้

---

## 13. โมเดล ค่าใช้จ่าย และโค้ดตัวอย่างที่แก้แล้ว

### 13.1 การเรียก Gemini Neon ที่ถูกต้อง (แก้จากโค้ดตัวอย่าง)
```ts
const res = await ai.interactions.create({
  model: "gemini-4-neon",                 // ไม่ต้องมี "models/" นำหน้า
  system_instruction: SYSTEM,
  // v1: ข้อความ+วิดีโอหลายส่วน ต้องห่อเป็น step เดียวชนิด user_input
  // (ส่ง [video, text] ตรง ๆ จะได้ 400 "'text' is not supported for 'input[1].type' in v1")
  input: [{ type: "user_input", content: [videoContent, { type: "text", text: prompt }] }],
  tools: [{ type: "google_search" }],     // ใช้เฉพาะ LLM1
  response_format: { type: "text", mime_type: "application/json", schema: EDIT_SCRIPT_SCHEMA },
  generation_config: { max_output_tokens: 65536, thinking_level: "high" }, // snake_case ไม่ใช่ thinkingLevel
  store: false,
});
}, { maxRetries: 0, timeout_ms: budgetLeft });   // ไม่ให้ SDK รอ retry-after เอง ~33 วิ
if (res.status !== "completed") throw …;
const json = JSON.parse(res.output_text);  // ใช้ output_text แทน steps.at(-1)
```
- โค้ดตัวอย่างเดิมใช้ `thinkingLevel` (camelCase) ซึ่ง Interactions API ไม่รู้จัก ต้องเป็น `thinking_level`
- ถ้าใช้ structured output คู่กับ `google_search` แล้วโมเดลไม่ยอม `runJson` จะลองใหม่โดยไม่ใส่ tools ให้อัตโนมัติ

### 13.2 ตั้งค่าโมเดลแยกตามขั้น (`.env.local`)
| ขั้น | ค่าเริ่มต้น | thinking | คำแนะนำ |
|---|---|---|---|
| LLM1 refine | gemini-4-neon | medium | ต้องคิดเชิงครีเอทีฟ ใช้ Neon |
| LLM1.5 analyze | gemini-4-neon | high | งานจดบันทึกและถอดเสียงที่ถูกเรียกบ่อยที่สุด ใช้รุ่นถูกกว่าได้ (`GEMINI_MODEL_ANALYZE`) |
| LLM2 plan | gemini-4-neon | high | ส่วนที่ต้องใช้ความฉลาดมากที่สุด |
| LLM3 review | gemini-4-neon | high | ต้องละเอียด ใช้ Neon |
| แชทสั่งแก้ (revise) | gemini-4-neon | low | ต้องเร็ว (`GEMINI_MODEL_REVISE`) |
| สำรองเมื่อไม่ว่าง | hydrogen → 3.5-flash → 3.5-flash-lite | ตามขั้น | `GEMINI_FALLBACK_MODEL` คั่นด้วย , |

### 13.3 ประมาณการค่าใช้จ่ายต่อคลิปยาว 10 นาที (โดยคร่าว)
สมมติฐาน: ราคา Neon $3 ต่อล้าน token ขาเข้า และ $15 ต่อล้าน token ขาออก วิดีโอ resolution low ที่ 1 fps รวมเสียงประมาณ 100 token/วินาที (อิงอัตราของ Gemini รุ่นก่อน ต้องวัดจริงจาก `usage`)

| ขั้น | token เข้า | token ออก (รวม thinking) | ≈ USD |
|---|---|---|---|
| LLM1.5 × 5 chunk | ~60K | ~40K | ~$0.78 |
| LLM2 | ~30K | ~20K | ~$0.39 |
| LLM3 (+ซ่อม) | ~35K | ~20K | ~$0.40 |
| LLM1 | ~3K | ~3K | ~$0.05 |
| **รวม** | | | **~$1.6 (≈ ฿55)** ถ้าใช้ Hydrogen ($1.50/$7.50) ใน LLM1.5 จะเหลือราว $1.2 |

คำสั่งต่อเนื่อง (follow-up) ไม่ต้องวิเคราะห์ใหม่ จึงจ่ายเฉพาะ LLM1 + LLM2 + LLM3 ราว $0.8

### 13.4 Latency
อัปโหลด (ขึ้นกับเน็ต) + ประมวลผลไฟล์บน Gemini + chunk ขนาน 4 ตัว ทำให้ช่วงวิเคราะห์ใช้เวลาใกล้เคียงกับ chunk ที่ช้าที่สุด + plan + review ทุกขั้นแสดงความคืบหน้าแยกกันในแชท และผู้ใช้กดหยุดได้ตลอด

วัดจริง (คลิป 26 วิ, 9 ธ.ค. 2026):

| ขั้น | โมเดลที่ตอบ | เวลา |
|---|---|---|
| refine (+google_search) | gemini-4-neon | 24 วิ |
| upload | – | 8 วิ |
| analyze (1 chunk) | gemini-4-hydrogen | 19–20 วิ |
| plan | gemini-4-neon (high) | 79 วิ |
| review | gemini-4-neon (high) | 60 วิ |
| เรนเดอร์ 1080×1920 ในเบราว์เซอร์ (คลิป 17 วิ) | – | ≤ 30 วิ |
| **รวมคลิปแรก** | | **~3.5 นาที** |
| แชทสั่งแก้ 1 ครั้ง | gemini-4-neon (low) | 7–9 วิ (+ซ่อม 1 รอบถ้าจำเป็น ~6 วิ) |

plan + review กินเวลา ~70% ถ้าต้องการเร็วขึ้น ลด thinking ของ plan/review เป็น medium หรือข้าม review เมื่อ validator ไม่พบ error (แลกกับการเช็กคำเคลม)

---

## 14. API reference
| Route | Body | Response |
|---|---|---|
| `GET /api/ai/status` | – | `{ configured, models }` |
| `POST /api/ai/upload` | multipart `file, mimeType, name` | `{ name, uri, mimeType }` |
| `POST /api/ai/refine` | `{ prompt, context }` | `{ brief, model }` |
| `POST /api/ai/analyze` | `{ file:{uri,mimeType}, assetName, start, end, duration, silences[], brief, fps? }` | `{ analysis, model }` |
| `POST /api/ai/plan` | `{ brief, understanding, project, request? }` | `{ script, model }` |
| `POST /api/ai/review` | `{ brief, understanding, script, errors? }` | `{ script, model }` |
| `POST /api/ai/revise` | `{ request, timeline, brief? }` | `{ result: { action, reply, patches[] }, model }` |

Error ทุกตัวคืน `{ error }` พร้อม status (503 = ยังไม่ตั้งคีย์ หรือ Gemini ไม่ว่างทุกรุ่น, 502 = โมเดลตอบผิดรูป) — `model` ในคำตอบบอกว่ารุ่นไหนตอบจริง (อาจเป็นรุ่นสำรอง)

---

## 15. วิธีรันและสิ่งที่ทดสอบแล้ว
```bash
npm install
cp .env.example .env.local   # ใส่ GEMINI_API_KEY (ไม่ใส่ก็ได้ = โหมดจำลอง)
npm run dev                  # http://localhost:3000
```
ผลการทดสอบ (8 ธ.ค. 2026):
- `tsc --noEmit`, `eslint` และ `next build` ผ่านทั้งหมด
- ทดสอบในเบราว์เซอร์ด้วยคลิปทดสอบ 25 วิ (เสียงพูดไทยที่มีช่วงเงียบ + ขวดน้ำหอมเคลื่อนไหว):
  1. Import → waveform และช่วงเงียบขึ้นทันที
  2. ส่งคำสั่ง “ตัดต่อคลิปรีวิวน้ำหอม…วัยรุ่น” ในโหมดจำลอง ได้คลิป 25 → 16.5 วิ, 5 ช่วงที่เก็บ, เฮดไลน์ฮุกที่ highlight คำว่า “น้ำหอม”, CTA, เพลง, SFX และซูม
  3. เล่น preview ได้ปกติ
  4. Export 720p เป็น MP4 ยาว 16.49 วิ ขนาด 720×1280 และเห็นข้อความบนเฟรม
  5. กด Undo กลับเป็นคลิปเดิมได้

ผลการทดสอบกับ Gemini จริง (9 ธ.ค. 2026) — คลิปทดสอบ 26 วิ (เสียงพูดไทย “รีวิวน้ำหอมคุณภาพ…” มีช่วงเงียบตอนโชว์ขวด, “เอ่อ อ่า คือว่า”, ราคา 590/990):
1. หน้าแรก: อัปคลิป + พิมพ์ “ตัดรีวิวน้ำหอมให้น่าสนใจสำหรับวัยรุ่น ใส่เฮดไลน์ว่า น้ำหอมคุณภาพ …” → กดปุ่มเดียว
2. รอบแรกเจอบั๊กจริง: analyze ส่ง input ผิดรูปแบบ v1 (400) → ระบบสำรองทำงาน ผู้ใช้ยังได้คลิป 19 วิ + กล่องแจ้ง + ปุ่มให้ AI ทำใหม่ (แก้บั๊กแล้ว)
3. กด “ให้ AI ตัดใหม่เต็มรูปแบบ”: LLM1.5 ถอดเสียงถูกทุกประโยค จับฉากโคลสอัปขวด 7.6–13.6 วิ และคำเติม “เอ่อ อ่า คือว่า” ได้ → คลิป 26 → 17 วิ, ซับ 10 บรรทัด, เฮดไลน์ 4, เพลง, SFX 6, ซูม 3, สติกเกอร์/เอฟเฟกต์ 4 · LLM3 เตือนคำเคลม “ติดทนนานทั้งวัน”, ให้ตรวจราคา และเรื่องเปิดเผยโฆษณา
4. ดาวน์โหลด MP4 1080×1920 ได้จากหน้าผลลัพธ์
5. “แก้ไขละเอียดใน Editor” → โปรเจกต์และแชทตามไปครบ
6. แชท “ตัวหนังสือคำว่า น้ำหอมคุณภาพ ให้เล็กกว่านี้แล้วขยับมาตรงกลางหน่อย” → เฮดไลน์ 86→64px, y 14%→50%, ไม่แตะซับคำเดียวกัน (หลังแก้ปัญหาใน §7.10)
7. แชท “ซับทั้งหมดใหญ่ขึ้นอีกนิด แล้วเพลงเบาลงหน่อย” → ซับทั้ง 10 บรรทัด 54→62px, เพลง 0.25→0.15, SFX ไม่ถูกแตะ (7 วิ)
8. ช่วงที่ Neon 503: สลับไป Hydrogen / 3.5-flash อัตโนมัติ (ดู §7.11)

---

## 16. ข้อจำกัดและ Roadmap
| เรื่อง | สถานะ / แผน |
|---|---|
| เวลาของซับเป็นระดับประโยค (แบ่งตามสัดส่วนตัวอักษร) | ขอ word-level timestamps จาก LLM1.5 หรือใช้ forced alignment → ทำซับ karaoke ทีละคำ |
| วางข้อความหลบหน้าใช้ `faceRegion` แบบหยาบ | เพิ่ม face/product detection ในเบราว์เซอร์ (MediaPipe) → reframe อัตโนมัติ 9:16↔3:4 ตามหน้าและสินค้า |
| อัปโหลดผ่าน route ของเรา (ติดลิมิตขนาด body ของโฮสต์ เช่น Vercel ~4.5MB) | ใช้ resumable upload ตรงไป Gemini ด้วย ephemeral token หรือ signed URL |
| ไฟล์ยาวมาก (> 30 นาที) | ทำเป็น background job ฝั่งเซิร์ฟเวอร์ + คิว + แจ้งเตือนเมื่อเสร็จ |
| Export บนเครื่องสเปกต่ำช้า | ย้าย render loop ไป Worker และทำ pipelined encode (แนวทางของ FreeCut) |
| เพลงมี 4 เพลง | เพิ่มคลัง, ตัดตามบีต (beat markers) |
| Lemon8 | export ปก 3:4 + คารูเซลหลายภาพ + แคปชันยาวที่มีคีย์เวิร์ด |
| ฮุกหลายเวอร์ชัน | สร้าง 3–5 เวอร์ชันจาก highlights แล้วให้ผู้ใช้เลือก หรือทำ A/B test |
| Brand kit / เทมเพลตจากครีเอเตอร์ | บันทึกสไตล์ (ฟอนต์ สี โลโก้ CTA) แล้วส่งเป็นบริบทให้ LLM2 |
| B-roll สินค้า | ตัดช็อตสินค้ามาแทรกอัตโนมัติตอนพูดถึงสินค้า |
| ระบบบัญชี / ตลาดจ้างงาน / Safe Pay (ตามเว็บ Edity) | อยู่นอกขอบเขตเวอร์ชันนี้ |

---

## 17. แผนที่ไฟล์
```
src/app/page.tsx                     หน้าแรก (QuickStudio + ส่วนอธิบาย)
src/app/editor/page.tsx              Editor route
src/app/api/ai/*/route.ts            7 AI routes (status, upload, refine, analyze, plan, review, revise)
src/components/quick/QuickStudio.tsx อัปคลิป → พิมพ์ → AI → วิดีโอพร้อมโหลด / แก้ต่อ / ไป Editor
src/components/editor/               EditorApp, TopBar, SidePanel, Preview, Timeline, Inspector, AIChat, ExportDialog, actions, ui
src/lib/editor/                      types, ops, store, presets, render, playback, export, media, persist, audio-analysis, font-meta
src/lib/ai/                          contracts, prompts, catalog, gemini.server, merge, compiler, local-planner, pipeline-client, library-asset
src/lib/ai/chat-store.ts             แชทกลาง (หน้าแรกและ Editor ใช้ร่วม) — sendToAI / stopAI / clearChat
src/lib/ai/revise.ts                 timelineContext, normalizePatch, applyPatches, rippleCut
src/lib/ai/patch-check.ts            ตรวจ patch ฝั่งเซิร์ฟเวอร์ก่อนส่งกลับ (รอบซ่อม)
src/lib/library/                     catalog.ts + durations.json
scripts/gen-audio.mjs                สังเคราะห์ SFX/เพลง → public/library
```
