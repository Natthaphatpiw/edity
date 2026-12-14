import Image from "next/image";
import Link from "next/link";
import { HomeDesk } from "@/components/home/HomeDesk";
import { HireList, JobsList, TemplatesRack } from "@/components/home/Sections";
import { Note } from "@/components/ui/Note";
import { SampleTag } from "@/components/ui/Marks";
import { ButtonLink } from "@/components/ui/Button";
import { HUB_ROWS } from "@/components/hub/HubIntro";
import { FEES } from "@/lib/api/types";
import { baht } from "@/lib/util/format";

/** one order followed through Safe Pay, worked out from the fees the server charges */
const SAMPLE_PRICE = 3500;
const SAFE_PAY = [
  { when: "วันที่จ้าง", text: `คุณจ่ายราคาแพ็กเกจบวกค่าบริการ ${FEES.buyerPct}% เงินเข้า Safe Pay ยังไม่ถึงครีเอเตอร์`, amount: SAMPLE_PRICE * (1 + FEES.buyerPct / 100) },
  { when: "ส่งร่าง", text: `ครีเอเตอร์ส่งคลิปให้ตรวจ คุณอนุมัติหรือขอแก้ ถ้าเงียบเกิน ${FEES.autoApproveHours} ชม. ระบบอนุมัติให้` },
  { when: "โพสต์จริงแล้ว", text: `Edity เช็กลิงก์โพสต์ แล้วปล่อยเงินให้ครีเอเตอร์ หักค่าบริการ ${FEES.creatorPct}%`, amount: SAMPLE_PRICE * (1 - FEES.creatorPct / 100) },
];

const MEMORY = [
  { tone: "sky" as const, tilt: -1.4, text: "ชอบซับขาวขอบดำ ไม่ใส่กล่อง" },
  { tone: "white" as const, tilt: 0.8, text: "เคยขอให้เพลงเบาลง 3 ครั้ง" },
  { tone: "lime" as const, tilt: -0.6, text: "เสียงป๊อปเฉพาะหัวข้อ ไม่เอาทุกคำ" },
];

/** the shot list the maker laid out for the idea on the note, by the second each shot starts */
const SHOTS = [
  ["0:00", "ฮุก ยิ้มถือลิปทั้ง 3 แท่ง"],
  ["0:02", "สวอชสีที่ 1 บนแขน"],
  ["0:04", "สวอชสีที่ 2"],
  ["0:06", "สวอชสีที่ 3"],
  ["0:09", "ทาจริง เทียบ 3 สี"],
  ["0:12", "ชี้ตะกร้า"],
];

const WRAP = "mx-auto max-w-[1240px] px-4 sm:px-6";
const LINK = "font-medium text-ink underline underline-offset-4 hover:text-sky-deep";

export default function Home() {
  return (
    <>
      <section className={`${WRAP} pt-7 md:pt-10 short:pt-5`}>
        <HomeDesk />
      </section>

      <section className={`${WRAP} pt-20 md:pt-24`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <h2 className="text-2xl font-bold md:text-3xl">
            ไม่มีคลิปตัวอย่าง <span className="whitespace-nowrap">ก็หยิบเทมเพลตไปใช้</span>
          </h2>
          <Link href="/templates" className={`${LINK} inline-flex min-h-11 items-center`}>
            ดูเทมเพลตทั้งหมด
          </Link>
        </div>
        <p className="mt-1 max-w-[60ch] text-ink-2">วางคลิปของคุณลงช่อง ข้อความ เสียง และจังหวะตัดมาครบ</p>
        <div className="mt-7">
          <TemplatesRack />
        </div>

        <div className="mt-14 grid grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div>
            <h3 className="text-xl font-semibold">นึกออกแค่ในหัว ก็ให้ AI วางเทมเพลตให้</h3>
            <p className="mt-2 max-w-[48ch] text-ink-2">พิมพ์ไอเดียสั้น ๆ ได้ช่องถ่าย ข้อความ เสียงเอฟเฟกต์ และเพลงกลับมาครบ ยังไม่ต้องมีฟุตเทจ</p>
            <ButtonLink href="/templates/new" variant="line" className="mt-5">
              สร้างเทมเพลตด้วย AI
            </ButtonLink>
          </div>
          <div className="relative rounded-2xl bg-desk-2 px-5 pb-5 pt-8 sm:pl-[17rem] sm:pr-8 sm:pt-7">
            <div className="max-w-[250px] sm:absolute sm:-top-4 sm:left-5 sm:w-[228px]">
              <Note tone="lime" tilt={-2}>
                “เทมเพลตรีวิวลิป 3 เฉด สายน่ารัก จังหวะเร็ว จบด้วยชวนกดตะกร้า”
              </Note>
            </div>
            <ol className="mt-5 text-sm sm:mt-0">
              {SHOTS.map(([at, label]) => (
                <li key={at} className="flex gap-4 border-b border-line py-1.5 last:border-0">
                  <span className="tnum w-9 shrink-0 text-muted">{at}</span>
                  {label}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs">
              <SampleTag />
            </p>
          </div>
        </div>
      </section>

      <section className={`${WRAP} pt-24 md:pt-28`}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-9 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:items-center">
          <div>
            <h2 className="text-2xl font-bold">ตัดยิ่งบ่อย Edity ยิ่งตัดได้เหมือนคุณ</h2>
            <p className="mt-2 max-w-[50ch] text-ink-2">
              สิ่งที่คุณเลือกและขอให้แก้ถูกจดไว้เป็นโน้ต คุณเปิดดู แก้ ลบ หรือปิดไว้ชั่วคราวได้ที่หน้า{" "}
              <Link href="/account#memory" className={LINK}>
                สิ่งที่ AI จำเกี่ยวกับคุณ
              </Link>{" "}
              <SampleTag className="ml-1 align-[0.1em]" />
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
            {MEMORY.map((m, i) => (
              <Note as="li" key={m.text} tone={m.tone} tilt={m.tilt} className={i === 2 ? "min-h-24 max-sm:col-span-2" : "min-h-24"}>
                {m.text}
              </Note>
            ))}
          </ul>
        </div>
      </section>

      <section id="safe-pay" className={`${WRAP} scroll-mt-20 pt-24 md:pt-28`}>
        <h2 className="max-w-[24ch] text-2xl font-bold md:text-3xl">
          จ้างครีเอเตอร์ <span className="whitespace-nowrap">เงินพักไว้ที่ Safe Pay</span> <span className="whitespace-nowrap">จนคุณได้งาน</span>
        </h2>
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <div>
            <HireList />
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/hire">ค้นหาครีเอเตอร์</ButtonLink>
              <ButtonLink href="/employer/find" variant="line">
                ให้ AI ช่วยหาคนที่เหมาะ
              </ButtonLink>
            </div>
            <p className="mt-4 max-w-[52ch] text-sm text-ink-2">
              หรือ{" "}
              <Link href="/employer/jobs/new" className={LINK}>
                ลงประกาศงานฟรี
              </Link>{" "}
              แล้วรอครีเอเตอร์ยื่นข้อเสนอ ดู{" "}
              <Link href="/for-brands" className={LINK}>
                ราคาและวิธีทำงานสำหรับแบรนด์
              </Link>
            </p>
          </div>

          <div>
            <h3 className="text-lg font-semibold">จ้างคลิปละ {baht(SAMPLE_PRICE)} เงินไปอยู่ตรงไหนบ้าง</h3>
            <dl className="mt-3 border-b border-line">
              {SAFE_PAY.map((s) => (
                <div key={s.when} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 border-t border-line py-4 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto]">
                  <dt className="font-semibold">{s.when}</dt>
                  <dd className="text-sm text-ink-2 max-sm:order-3 max-sm:col-span-2 max-sm:mt-1 sm:pt-0.5">{s.text}</dd>
                  <dd className="tnum text-right font-semibold">{s.amount ? baht(s.amount) : ""}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 max-w-[52ch] text-sm text-ink-2">แลกเบอร์หรือ LINE ได้หลังชำระเงิน เงินของทั้งสองฝ่ายจึงอยู่ในความคุ้มครองตลอดงาน</p>
          </div>
        </div>
      </section>

      <section className={`${WRAP} pt-24 md:pt-28`}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold">แบรนด์กำลังหาครีเอเตอร์อยู่</h2>
            <p className="mt-2 max-w-[50ch] text-ink-2">ยื่นข้อเสนอพร้อมราคาของคุณ มีแต่เจ้าของประกาศที่เห็นราคานั้น</p>
            <div className="mt-5">
              <JobsList />
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-bold">
              งานที่รับแล้ว <span className="whitespace-nowrap">ดูแลใน Creator Hub</span>
            </h2>
            <p className="mt-2 max-w-[50ch] text-ink-2">บัญชีเดียวกับที่ใช้ตัดคลิป เริ่มใช้ฟรี</p>
            <dl className="mt-5 divide-y divide-line-2 border-y border-line-2">
              {HUB_ROWS.map(([name, what]) => (
                <div key={name} className="grid grid-cols-1 gap-x-6 py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                  <dt className="font-medium">{name}</dt>
                  <dd className="text-sm text-ink-2 sm:pt-0.5">{what}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-2 flex flex-wrap gap-x-6">
              <Link href="/hub" className={`${LINK} inline-flex min-h-11 items-center text-sm`}>
                เปิด Creator Hub
              </Link>
              <Link href="/for-creators" className={`${LINK} inline-flex min-h-11 items-center text-sm`}>
                ดูตัวอย่างและราคา
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className={`${WRAP} pt-24 md:pt-28`}>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-8">
          <div className="max-w-[40ch] pb-6">
            <h2 className="text-3xl font-bold">
              <span className="whitespace-nowrap">คลิปต่อไป</span> <span className="whitespace-nowrap">ให้น้อง Edity ตัด</span>
            </h2>
            <p className="mt-2 text-ink-2">ฟุตเทจดิบ 1 ไฟล์ กับคลิปเก่าที่คุณชอบ 1 คลิป แค่นั้นพอ</p>
            <ButtonLink href="/studio" size="lg" className="mt-6">
              เริ่มตัดคลิป
            </ButtonLink>
          </div>
          <Image src="/brand/mascot.png" alt="น้อง Edity" width={520} height={508} className="pointer-events-none w-[170px] select-none md:w-[240px]" />
        </div>
      </section>
    </>
  );
}
