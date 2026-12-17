# Edity · ดัชนีเส้นทาง Phase 2

[กลับแผนและผลตรวจ](UX_UI_Phone_plan.md) · 17 ธันวาคม 2569 · รอบสำรวจ Web `72e7cb1` และ API `4a57435` · Local QA

[ตรวจซ้ำ 17 ธ.ค. 2569](UX_UI_Phone_plan.md#followup) · Android `9590dc8` เปิดถูกปลายทาง 9/9 กรณี · iOS `ee51211` และ Web `967fcff` แยกร่างและสื่อตามบัญชี · บัญชี Google จริงผ่านทั้งสองแอป ค่า HTTP และจำนวนรายการด้านล่างเป็นหลักฐานรอบสำรวจเดิม

เทียบไฟล์ `src/app/**/page.tsx` กับ Web `54a46fb` หลังตัดชื่อ route group และเทียบชุด method กับ path ที่ Hono ลงทะเบียนจริงใน `app.routes` กับ API `846f448` โดยตัด ALL และ OPTIONS ออก ไม่พบรายการเดิมหาย เว็บ 65 → 65 และ API 171 → 191 ส่วน `/api/auth/*` อยู่บน Next.js และนับแยกจาก API ชุดนี้

เลือกกลุ่มหลักเพียงกลุ่มเดียวต่อรายการเพื่อให้รวมยอดได้ ฟีเจอร์ที่ใช้ร่วมกัน เช่น F02 เรียก compile ของ F03, F15 ใช้หน้าแผนร่วมกับ F14 และ F16 รวมการแจ้งเตือน ให้ดูหลักฐานของกลุ่มที่เกี่ยวข้องประกอบ จำนวนเส้นทางเท่ากันยังบอกไม่ได้ว่าทุกปุ่มทำงานเหมือนเดิม

## สรุปตามกลุ่ม

| กลุ่ม | หน้าเว็บ | API ทั้งหมด | API เพิ่ม |
|---|---:|---:|---:|
| F00 | 5 | 6 | 2 |
| F01 | 11 | 2 | 0 |
| F02 | 1 | 24 | 0 |
| F03 | 1 | 10 | 9 |
| F04 | 1 | 8 | 0 |
| F05 | 1 | 4 | 1 |
| F06 | 3 | 19 | 2 |
| F07 | 6 | 12 | 0 |
| F08 | 3 | 11 | 0 |
| F09 | 1 | 12 | 0 |
| F10 | 8 | 16 | 0 |
| F11 | 10 | 16 | 0 |
| F12 | 1 | 4 | 0 |
| F13 | 1 | 2 | 0 |
| F14 | 1 | 10 | 0 |
| F15 | 1 | 2 | 0 |
| F16 | 2 | 15 | 6 |
| F17 | 8 | 18 | 0 |
| รวม | 65 | 191 | 20 |

## Web → มือถือ

Chrome 1368×916 ภาษาไทย จำกัดคำขอไว้ในเครื่อง ใช้ Creator 35 หน้า Brand 12 หน้าและ Guest 18 หน้า ทดสอบ 1 บทบาทหลักต่อเส้นทาง แล้วทวน Admin อีก 8 หน้าโดยใช้บัญชีผู้ดูแลชั่วคราว HTTP แสดงผลสุดท้ายหลัง redirect จำนวน control คือ button, a, input, select และ textarea ใน DOM ขณะเก็บ รวมเมนูร่วมและสิ่งที่อาจถูกซ่อน ไม่ได้คลิกครบตามจำนวนนี้

ตรวจปลายทางมือถือจาก `Edity/App/Route.swift`, `Router.swift` และ `nav/Links.kt` ร่วมกับภาพจากสองเครื่องตามรหัสในแผน `[id]` และ `[token]` เป็นตัวแทนค่า QA กรณี `/hub/services/[id]` ใช้รหัสที่ไม่มีอยู่ หน้า Admin ตรวจการปฏิเสธก่อน แล้วตรวจการอ่านข้อมูลด้วยบัญชี Admin ที่มีสิทธิ์ กรณี callback หรือ reset จาก Guest เป็นการเปิดหน้าเปล่าโดยไม่มีรหัสจริง

| ID | หน้าเว็บ | บทบาท | HTTP | Controls | ปลายทางบนมือถือหรือข้อจำกัด |
|---|---|---|---:|---:|---|
| W01 · F00 | `/` | guest | 200 | 62 | Home |
| W02 · F00 | `/for-brands` | guest | 200 | 25 | For brands |
| W03 · F00 | `/for-creators` | guest | 200 | 23 | For creators |
| W04 · F00 | `/privacy` | guest | 200 | 41 | Privacy |
| W05 · F00 | `/terms` | guest | 200 | 40 | Terms |
| W06 · F01 | `/auth/callback` | guest | 200 | 19 | ขั้นตอนย่อยของ Auth บนเว็บ · ใช้ฟอร์มมือถือหรือเบราว์เซอร์ตามลิงก์ |
| W07 · F01 | `/auth/email-otp` | guest | 200 | 27 | ขั้นตอนย่อยของ Auth บนเว็บ · ใช้ฟอร์มมือถือหรือเบราว์เซอร์ตามลิงก์ |
| W08 · F01 | `/auth/error` | guest | 200 | 19 | ขั้นตอนย่อยของ Auth บนเว็บ · ใช้ฟอร์มมือถือหรือเบราว์เซอร์ตามลิงก์ |
| W09 · F01 | `/auth/forgot-password` | guest | 200 | 21 | ขั้นตอนย่อยของ Auth บนเว็บ · ใช้ฟอร์มมือถือหรือเบราว์เซอร์ตามลิงก์ |
| W10 · F01 | `/auth/redirect` | guest | 200 | 30 | ขั้นตอนย่อยของ Auth บนเว็บ · ใช้ฟอร์มมือถือหรือเบราว์เซอร์ตามลิงก์ |
| W11 · F01 | `/auth/reset-link-sent` | guest | 200 | 19 | ขั้นตอนย่อยของ Auth บนเว็บ · ใช้ฟอร์มมือถือหรือเบราว์เซอร์ตามลิงก์ |
| W12 · F01 | `/auth/reset-password` | guest | 200 | 24 | ขั้นตอนย่อยของ Auth บนเว็บ · ใช้ฟอร์มมือถือหรือเบราว์เซอร์ตามลิงก์ |
| W13 · F01 | `/auth/sign-in` | guest | 200 | 30 | Sign in |
| W14 · F01 | `/auth/sign-out` | guest | 200 | 30 | ออกจากบัญชีใน Settings · ห้ามใช้ลิงก์เว็บเป็นปุ่มออกจากแอป |
| W15 · F01 | `/auth/sign-up` | guest | 200 | 30 | สมัครในหน้าเข้าสู่ระบบของ iOS และ Sign up ใน Android |
| W16 · F01 | `/auth/verify-email` | guest | 200 | 21 | ขั้นตอนย่อยของ Auth บนเว็บ · ใช้ฟอร์มมือถือหรือเบราว์เซอร์ตามลิงก์ |
| W17 · F02 | `/studio` | creator | 200 | 47 | Studio · โหมดตามต้นแบบและบรีฟออเดอร์ผ่าน F02d/e · BUG-008 ปิด |
| W18 · F03 | `/editor` | creator | 200 | 103 | iOS เปิดงานล่าสุด · Android ให้เลือกงาน · แยกร่างและสื่อในเครื่องตามบัญชี EV-D |
| W19 · F04 | `/hub/videos` | creator | 200 | 37 | Videos · เปิดแท็บลิงก์และเลือกคลิปตามออเดอร์ผ่าน F04d/e · BUG-009 ปิด |
| W20 · F05 | `/images` | creator | 200 | 42 | Images |
| W21 · F06 | `/templates` | creator | 200 | 77 | Templates · `tab=styles` ผ่าน F06c · BUG-007 ปิด |
| W22 · F06 | `/templates/[id]` | creator | 200 | 32 | Template detail |
| W23 · F06 | `/templates/new` | creator | 200 | 33 | Template new |
| W24 · F07 | `/hire` | creator | 200 | 94 | Work · Hire |
| W25 · F07 | `/hire/creators/[id]` | creator | 200 | 26 | Creator |
| W26 · F07 | `/hire/services/[id]` | creator | 200 | 35 | Service |
| W27 · F07 | `/jobs` | creator | 200 | 43 | Work |
| W28 · F07 | `/jobs/[id]` | creator | 200 | 23 | Job |
| W29 · F07 | `/jobs/new` | brand | 200 | 78 | ลงประกาศงาน · เว็บส่งต่อไป /employer/jobs/new |
| W30 · F08 | `/deal/[token]` | brand | 200 | 6 | Deal link |
| W31 · F08 | `/hub/deals` | creator | 200 | 35 | Deals |
| W32 · F08 | `/orders/[id]` | creator | 200 | 24 | Order room |
| W33 · F09 | `/review/[token]` | guest | 200 | 17 | Review room |
| W34 · F10 | `/hub` | creator | 200 | 42 | Me · Creator hub |
| W35 · F10 | `/hub/mediakit` | creator | 200 | 60 | Media Kit settings |
| W36 · F10 | `/hub/portfolio` | creator | 200 | 33 | Portfolio |
| W37 · F10 | `/hub/profile` | creator | 200 | 89 | Creator profile |
| W38 · F10 | `/hub/services` | creator | 200 | 33 | Services |
| W39 · F10 | `/hub/services/[id]` | creator | 200 | 32 | ฟอร์มแก้ไข · แจ้งเมื่อไม่พบบริการในบัญชี F10e · BUG-005 ปิด |
| W40 · F10 | `/hub/services/new` | creator | 200 | 68 | ฟอร์มลงบริการโดยตรง F10c · BUG-005 ปิด |
| W41 · F10 | `/m/[handle]` | guest | 200 | 3 | Media Kit สาธารณะ |
| W42 · F11 | `/employer` | brand | 200 | 46 | Employer home |
| W43 · F11 | `/employer/campaigns` | brand | 200 | 31 | Campaigns |
| W44 · F11 | `/employer/find` | brand | 200 | 74 | Find |
| W45 · F11 | `/employer/jobs` | brand | 200 | 31 | My jobs |
| W46 · F11 | `/employer/jobs/new` | brand | 200 | 78 | ฟอร์มลงประกาศงาน F11c · BUG-006 ปิด |
| W47 · F11 | `/employer/orders` | brand | 200 | 31 | Employer orders |
| W48 · F11 | `/employer/packs` | brand | 200 | 32 | Packs |
| W49 · F11 | `/employer/plan` | brand | 200 | 32 | Employer plan |
| W50 · F11 | `/employer/profile` | brand | 200 | 56 | Employer profile |
| W51 · F11 | `/employer/saved` | brand | 200 | 31 | Saved |
| W52 · F12 | `/hub/planner` | creator | 200 | 119 | Planner |
| W53 · F13 | `/hub/finance` | creator | 200 | 42 | Finance |
| W54 · F14 | `/account` | creator | 200 | 39 | Credits ตามปกติ · `#orders` เปิดแชท F14d · BUG-010 ปิด |
| W55 · F15 | `/hub/plan` | creator | 200 | 37 | Creator plan และทางเชิญเพื่อน |
| W56 · F16 | `/account/settings/account` | creator | 200 | 30 | Settings แล้วเลือกเมนูย่อย |
| W57 · F16 | `/account/settings/security` | creator | 200 | 38 | Settings แล้วเลือกเมนูย่อย |
| W58 · F17 | `/admin` | creator ปฏิเสธ · admin อ่านได้ | 200 | 3 / 27 | เว็บเท่านั้น · ผู้ดูแลเห็น ภาพรวมระบบ |
| W59 · F17 | `/admin/costs` | creator ปฏิเสธ · admin อ่านได้ | 200 | 3 / 26 | เว็บเท่านั้น · ผู้ดูแลเห็น ต้นทุนรายวัน |
| W60 · F17 | `/admin/log` | creator ปฏิเสธ · admin อ่านได้ | 200 | 3 / 21 | เว็บเท่านั้น · ผู้ดูแลเห็น บันทึกการแก้ไข |
| W61 · F17 | `/admin/money` | creator ปฏิเสธ · admin อ่านได้ | 200 | 3 / 22 | เว็บเท่านั้น · ผู้ดูแลเห็น เงินเข้าและออก |
| W62 · F17 | `/admin/revenue` | creator ปฏิเสธ · admin อ่านได้ | 200 | 3 / 35 | เว็บเท่านั้น · ผู้ดูแลเห็น รายได้และราคา |
| W63 · F17 | `/admin/settings` | creator ปฏิเสธ · admin อ่านได้ | 200 | 3 / 22 | เว็บเท่านั้น · ผู้ดูแลเห็น โมเดลและค่าระบบ |
| W64 · F17 | `/admin/users` | creator ปฏิเสธ · admin อ่านได้ | 200 | 3 / 37 | เว็บเท่านั้น · ผู้ดูแลเห็น ผู้ใช้ |
| W65 · F17 | `/admin/users/[id]` | creator ปฏิเสธ · admin อ่านได้ | 200 | 3 / 40 | เว็บเท่านั้น · ผู้ดูแลเห็น ครีเอเตอร์ทดลอง |

## Backend API

รายการตามการประกาศ route ตัวเลข 276 ในแผนคือจำนวนข้อยืนยันในชุดทดสอบที่ผ่าน ไม่ได้หมายถึงการยิงทดสอบครบทุก endpoint แบบ end-to-end

| ID | Method | Path | เทียบฐาน |
|---|---|---|---|
| K001 · F00 | GET | `/` | เดิม |
| K002 · F00 | GET | `/health` | เดิม |
| K003 · F00 | GET | `/v1/app/catalog` | เพิ่ม |
| K004 · F00 | GET | `/v1/app/config` | เพิ่ม |
| K005 · F00 | GET | `/v1/cron/sweep` | เดิม |
| K006 · F00 | POST | `/v1/events` | เดิม |
| K007 · F01 | GET | `/v1/auth/me` | เดิม |
| K008 · F01 | PATCH | `/v1/auth/me` | เดิม |
| K009 · F02 | POST | `/v1/ai-tools/bio-coach` | เดิม |
| K010 · F02 | POST | `/v1/ai-tools/compliance` | เดิม |
| K011 · F02 | POST | `/v1/ai-tools/hooks` | เดิม |
| K012 · F02 | POST | `/v1/ai-tools/proposal-coach` | เดิม |
| K013 · F02 | POST | `/v1/ai-tools/script` | เดิม |
| K014 · F02 | POST | `/v1/ai-tools/smart-brief` | เดิม |
| K015 · F02 | POST | `/v1/ai/analyze` | เดิม |
| K016 · F02 | POST | `/v1/ai/clarify` | เดิม |
| K017 · F02 | GET | `/v1/ai/files/:id` | เดิม |
| K018 · F02 | POST | `/v1/ai/jobs` | เดิม |
| K019 · F02 | DELETE | `/v1/ai/jobs/:id` | เดิม |
| K020 · F02 | GET | `/v1/ai/jobs/:id` | เดิม |
| K021 · F02 | POST | `/v1/ai/overlays` | เดิม |
| K022 · F02 | POST | `/v1/ai/plan` | เดิม |
| K023 · F02 | GET | `/v1/ai/preview` | เดิม |
| K024 · F02 | POST | `/v1/ai/preview` | เดิม |
| K025 · F02 | POST | `/v1/ai/refine` | เดิม |
| K026 · F02 | POST | `/v1/ai/review` | เดิม |
| K027 · F02 | POST | `/v1/ai/revise` | เดิม |
| K028 · F02 | GET | `/v1/ai/status` | เดิม |
| K029 · F02 | POST | `/v1/ai/style-reference` | เดิม |
| K030 · F02 | POST | `/v1/ai/synthesize` | เดิม |
| K031 · F02 | POST | `/v1/ai/upload` | เดิม |
| K032 · F02 | POST | `/v1/workflows/ai` | เดิม |
| K033 · F03 | POST | `/v1/edit/apply` | เพิ่ม |
| K034 · F03 | POST | `/v1/edit/check` | เพิ่ม |
| K035 · F03 | POST | `/v1/edit/compile` | เพิ่ม |
| K036 · F03 | POST | `/v1/edit/context` | เพิ่ม |
| K037 · F03 | POST | `/v1/edit/local` | เพิ่ม |
| K038 · F03 | POST | `/v1/edit/openings` | เพิ่ม |
| K039 · F03 | POST | `/v1/edit/takes` | เพิ่ม |
| K040 · F03 | POST | `/v1/edit/timeline` | เพิ่ม |
| K041 · F03 | POST | `/v1/edit/understanding` | เพิ่ม |
| K042 · F03 | GET | `/v1/sounds` | เดิม |
| K043 · F04 | GET | `/v1/files/*` | เดิม |
| K044 · F04 | GET | `/v1/hub/videos` | เดิม |
| K045 · F04 | POST | `/v1/hub/videos` | เดิม |
| K046 · F04 | DELETE | `/v1/hub/videos/:id` | เดิม |
| K047 · F04 | GET | `/v1/hub/videos/:id` | เดิม |
| K048 · F04 | PATCH | `/v1/hub/videos/:id` | เดิม |
| K049 · F04 | POST | `/v1/uploads` | เดิม |
| K050 · F04 | GET | `/v1/uploads/status` | เดิม |
| K051 · F05 | POST | `/v1/ai-tools/lemon8` | เดิม |
| K052 · F05 | POST | `/v1/ai/image` | เดิม |
| K053 · F05 | POST | `/v1/ai/pictures` | เดิม |
| K054 · F05 | POST | `/v1/edit/lemon8` | เพิ่ม |
| K055 · F06 | POST | `/v1/ai/template` | เดิม |
| K056 · F06 | POST | `/v1/edit/template` | เพิ่ม |
| K057 · F06 | POST | `/v1/edit/template/fill` | เพิ่ม |
| K058 · F06 | GET | `/v1/style-packs` | เดิม |
| K059 · F06 | POST | `/v1/style-packs` | เดิม |
| K060 · F06 | DELETE | `/v1/style-packs/:id` | เดิม |
| K061 · F06 | PATCH | `/v1/style-packs/:id` | เดิม |
| K062 · F06 | POST | `/v1/style-packs/:id/claim` | เดิม |
| K063 · F06 | GET | `/v1/style-packs/mine` | เดิม |
| K064 · F06 | GET | `/v1/templates` | เดิม |
| K065 · F06 | POST | `/v1/templates` | เดิม |
| K066 · F06 | DELETE | `/v1/templates/:id` | เดิม |
| K067 · F06 | GET | `/v1/templates/:id` | เดิม |
| K068 · F06 | PATCH | `/v1/templates/:id` | เดิม |
| K069 · F06 | POST | `/v1/templates/:id/export` | เดิม |
| K070 · F06 | POST | `/v1/templates/:id/save` | เดิม |
| K071 · F06 | POST | `/v1/templates/:id/unlock-credits` | เดิม |
| K072 · F06 | POST | `/v1/templates/:id/use` | เดิม |
| K073 · F06 | GET | `/v1/templates/mine` | เดิม |
| K074 · F07 | GET | `/v1/market/creators` | เดิม |
| K075 · F07 | GET | `/v1/market/creators/:id` | เดิม |
| K076 · F07 | GET | `/v1/market/jobs` | เดิม |
| K077 · F07 | POST | `/v1/market/jobs` | เดิม |
| K078 · F07 | GET | `/v1/market/jobs/:id` | เดิม |
| K079 · F07 | POST | `/v1/market/jobs/:id/close` | เดิม |
| K080 · F07 | POST | `/v1/market/jobs/:id/proposals` | เดิม |
| K081 · F07 | POST | `/v1/market/jobs/:id/proposals/:pid/accept` | เดิม |
| K082 · F07 | GET | `/v1/market/jobs/mine` | เดิม |
| K083 · F07 | GET | `/v1/market/meta` | เดิม |
| K084 · F07 | GET | `/v1/market/services` | เดิม |
| K085 · F07 | GET | `/v1/market/services/:id` | เดิม |
| K086 · F08 | GET | `/v1/market/deals` | เดิม |
| K087 · F08 | POST | `/v1/market/deals` | เดิม |
| K088 · F08 | POST | `/v1/market/deals/:id/cancel` | เดิม |
| K089 · F08 | GET | `/v1/market/deals/:token` | เดิม |
| K090 · F08 | POST | `/v1/market/deals/:token/accept` | เดิม |
| K091 · F08 | GET | `/v1/market/orders` | เดิม |
| K092 · F08 | POST | `/v1/market/orders` | เดิม |
| K093 · F08 | GET | `/v1/market/orders/:id` | เดิม |
| K094 · F08 | POST | `/v1/market/orders/:id/actions` | เดิม |
| K095 · F08 | POST | `/v1/market/orders/:id/messages` | เดิม |
| K096 · F08 | POST | `/v1/market/orders/:id/review` | เดิม |
| K097 · F09 | POST | `/v1/reviews` | เดิม |
| K098 · F09 | DELETE | `/v1/reviews/:id` | เดิม |
| K099 · F09 | PATCH | `/v1/reviews/:id` | เดิม |
| K100 · F09 | POST | `/v1/reviews/:id/release` | เดิม |
| K101 · F09 | POST | `/v1/reviews/:id/version` | เดิม |
| K102 · F09 | GET | `/v1/reviews/:token` | เดิม |
| K103 · F09 | POST | `/v1/reviews/:token/approve` | เดิม |
| K104 · F09 | POST | `/v1/reviews/:token/changes` | เดิม |
| K105 · F09 | POST | `/v1/reviews/:token/comments` | เดิม |
| K106 · F09 | PATCH | `/v1/reviews/:token/comments/:cid` | เดิม |
| K107 · F09 | POST | `/v1/reviews/:token/unlock` | เดิม |
| K108 · F09 | GET | `/v1/reviews/mine` | เดิม |
| K109 · F10 | GET | `/v1/hub/invites` | เดิม |
| K110 · F10 | POST | `/v1/hub/invites/:id` | เดิม |
| K111 · F10 | GET | `/v1/hub/overview` | เดิม |
| K112 · F10 | PUT | `/v1/hub/portfolio` | เดิม |
| K113 · F10 | GET | `/v1/hub/profile` | เดิม |
| K114 · F10 | PUT | `/v1/hub/profile` | เดิม |
| K115 · F10 | GET | `/v1/hub/services` | เดิม |
| K116 · F10 | POST | `/v1/hub/services` | เดิม |
| K117 · F10 | DELETE | `/v1/hub/services/:id` | เดิม |
| K118 · F10 | PUT | `/v1/hub/services/:id` | เดิม |
| K119 · F10 | GET | `/v1/mediakit/:handle` | เดิม |
| K120 · F10 | POST | `/v1/mediakit/:handle/event` | เดิม |
| K121 · F10 | POST | `/v1/mediakit/:handle/inquire` | เดิม |
| K122 · F10 | PUT | `/v1/mediakit/hub/config` | เดิม |
| K123 · F10 | PATCH | `/v1/mediakit/hub/inquiries/:id` | เดิม |
| K124 · F10 | GET | `/v1/mediakit/hub/radar` | เดิม |
| K125 · F11 | GET | `/v1/employer/campaigns` | เดิม |
| K126 · F11 | POST | `/v1/employer/campaigns` | เดิม |
| K127 · F11 | GET | `/v1/employer/campaigns/:id` | เดิม |
| K128 · F11 | PATCH | `/v1/employer/campaigns/:id` | เดิม |
| K129 · F11 | POST | `/v1/employer/campaigns/:id/invite` | เดิม |
| K130 · F11 | DELETE | `/v1/employer/campaigns/:id/members/:mid` | เดิม |
| K131 · F11 | POST | `/v1/employer/campaigns/:id/members/:mid/hire` | เดิม |
| K132 · F11 | POST | `/v1/employer/match` | เดิม |
| K133 · F11 | GET | `/v1/employer/overview` | เดิม |
| K134 · F11 | GET | `/v1/employer/packs` | เดิม |
| K135 · F11 | GET | `/v1/employer/plan` | เดิม |
| K136 · F11 | GET | `/v1/employer/profile` | เดิม |
| K137 · F11 | PUT | `/v1/employer/profile` | เดิม |
| K138 · F11 | GET | `/v1/employer/saved` | เดิม |
| K139 · F11 | DELETE | `/v1/employer/saved/:id` | เดิม |
| K140 · F11 | PUT | `/v1/employer/saved/:id` | เดิม |
| K141 · F12 | GET | `/v1/hub/planner` | เดิม |
| K142 · F12 | POST | `/v1/hub/planner/items` | เดิม |
| K143 · F12 | DELETE | `/v1/hub/planner/items/:id` | เดิม |
| K144 · F12 | PATCH | `/v1/hub/planner/items/:id` | เดิม |
| K145 · F13 | GET | `/v1/hub/finance/summary` | เดิม |
| K146 · F13 | PUT | `/v1/hub/finance/tax-info` | เดิม |
| K147 · F14 | GET | `/v1/credits` | เดิม |
| K148 · F14 | GET | `/v1/credits/history` | เดิม |
| K149 · F14 | GET | `/v1/hub/plan` | เดิม |
| K150 · F14 | POST | `/v1/hub/plan` | เดิม |
| K151 · F14 | GET | `/v1/payments` | เดิม |
| K152 · F14 | GET | `/v1/payments/:id` | เดิม |
| K153 · F14 | POST | `/v1/payments/:id/slip` | เดิม |
| K154 · F14 | POST | `/v1/payments/:id/test` | เดิม |
| K155 · F14 | GET | `/v1/payments/catalog` | เดิม |
| K156 · F14 | POST | `/v1/payments/checkout` | เดิม |
| K157 · F15 | POST | `/v1/referrals/claim` | เดิม |
| K158 · F15 | GET | `/v1/referrals/me` | เดิม |
| K159 · F16 | GET | `/v1/cron/push` | เพิ่ม |
| K160 · F16 | POST | `/v1/me/delete` | เพิ่ม |
| K161 · F16 | DELETE | `/v1/me/devices` | เพิ่ม |
| K162 · F16 | PUT | `/v1/me/devices` | เพิ่ม |
| K163 · F16 | POST | `/v1/me/devices/retire` | เพิ่ม |
| K164 · F16 | DELETE | `/v1/me/memory` | เดิม |
| K165 · F16 | GET | `/v1/me/memory` | เดิม |
| K166 · F16 | POST | `/v1/me/memory/edits` | เดิม |
| K167 · F16 | PUT | `/v1/me/memory/enabled` | เดิม |
| K168 · F16 | POST | `/v1/me/memory/events` | เดิม |
| K169 · F16 | PUT | `/v1/me/memory/notes` | เดิม |
| K170 · F16 | POST | `/v1/me/memory/styles` | เดิม |
| K171 · F16 | DELETE | `/v1/me/memory/styles/:sid` | เดิม |
| K172 · F16 | PATCH | `/v1/me/memory/styles/:sid` | เดิม |
| K173 · F16 | GET | `/v1/me/waiting` | เพิ่ม |
| K174 · F17 | GET | `/v1/admin/actions` | เดิม |
| K175 · F17 | GET | `/v1/admin/money` | เดิม |
| K176 · F17 | GET | `/v1/admin/money/orders/:id` | เดิม |
| K177 · F17 | POST | `/v1/admin/money/orders/:id/settle` | เดิม |
| K178 · F17 | POST | `/v1/admin/money/payments/:id/confirm` | เดิม |
| K179 · F17 | POST | `/v1/admin/money/payments/:id/refunded` | เดิม |
| K180 · F17 | POST | `/v1/admin/money/payments/:id/reject` | เดิม |
| K181 · F17 | POST | `/v1/admin/money/payouts/:id/paid` | เดิม |
| K182 · F17 | POST | `/v1/admin/money/payouts/:id/void` | เดิม |
| K183 · F17 | GET | `/v1/admin/money/royalties` | เดิม |
| K184 · F17 | POST | `/v1/admin/money/royalties` | เดิม |
| K185 · F17 | GET | `/v1/admin/overview` | เดิม |
| K186 · F17 | GET | `/v1/admin/revenue` | เดิม |
| K187 · F17 | GET | `/v1/admin/settings` | เดิม |
| K188 · F17 | GET | `/v1/admin/users` | เดิม |
| K189 · F17 | GET | `/v1/admin/users/:id` | เดิม |
| K190 · F17 | PATCH | `/v1/admin/users/:id` | เดิม |
| K191 · F17 | POST | `/v1/admin/users/:id/credits` | เดิม |
