import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HomeDesk } from "@/components/home/HomeDesk";
import { HireList, JobsList, TemplatesRack } from "@/components/home/Sections";
import { Note } from "@/components/ui/Note";
import { SampleTag } from "@/components/ui/Marks";
import { ButtonLink } from "@/components/ui/Button";
import { HUB_ROWS } from "@/components/hub/HubIntro";
import { FEES } from "@/lib/api/types";

const SAFE_PAY = [
  { who: "นายจ้าง", text: "เลือกแพ็กเกจ ชำระเข้า Safe Pay", note: `ค่าบริการ ${FEES.buyerPct}% บวกเพิ่มจากราคา` },
  { who: "ครีเอเตอร์", text: "ถ่าย ตัด แล้วส่งร่างให้ตรวจก่อนลง", note: "ลิงก์ร่างแนบในออเดอร์" },
  { who: "นายจ้าง", text: "อนุมัติร่าง หรือขอแก้ตามจำนวนรอบในแพ็กเกจ", note: `เงียบเกิน ${FEES.autoApproveHours} ชม. ระบบอนุมัติให้` },
  { who: "ครีเอเตอร์", text: "ลงโพสต์จริง แล้วแนบลิงก์โพสต์", note: "" },
  { who: "Edity", text: "ยืนยันโพสต์แล้ว ปล่อยเงินให้ครีเอเตอร์", note: `หักค่าบริการ ${FEES.creatorPct}%` },
];

const MEMORY = [
  { tone: "sky" as const, tilt: -1.4, text: "ชอบซับขาวขอบดำ ไม่ใส่กล่อง" },
  { tone: "lime" as const, tilt: 1.1, text: "เสียงป๊อปเฉพาะหัวข้อ ไม่เอาทุกคำ" },
  { tone: "white" as const, tilt: -0.6, text: "เคยขอให้เพลงเบาลง 3 ครั้ง" },
  { tone: "sky" as const, tilt: 1.6, text: "ไม่ชอบทรานสิชันหมุน" },
];

export default function Home() {
  return (
    <>
      {/* ---------------- first viewport: the desk ---------------- */}
      <section className="mx-auto max-w-[1240px] px-4 pb-16 pt-7 sm:px-6 md:pt-10">
        <HomeDesk />
      </section>

      {/* ---------------- templates ---------------- */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="border-t border-line-2 py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.1rem]">
                ไม่มีคลิปตัวอย่าง <span className="whitespace-nowrap">ก็หยิบเทมเพลตไปใช้</span>
              </h2>
              <p className="mt-2 max-w-[60ch] text-ink-2">วางคลิปของคุณลงช่อง ข้อความ เสียง และจังหวะตัดมาครบ เลื่อนดูตัวอย่างได้โดยชี้ที่ภาพ</p>
            </div>
            <ButtonLink href="/templates" variant="line">
              ดูเทมเพลตทั้งหมด <ArrowRight size={16} />
            </ButtonLink>
          </div>
          <div className="mt-8">
            <TemplatesRack />
          </div>

          <div className="mt-10 grid grid-cols-[minmax(0,1fr)] items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div>
              <h3 className="text-xl font-semibold">นึกออกแค่ในหัว ก็ให้ AI วางเทมเพลตให้</h3>
              <p className="mt-2 max-w-[52ch] text-ink-2">
                พิมพ์ไอเดีย Edity วางช่องถ่าย ข้อความ เสียงเอฟเฟกต์ และเพลงให้ครบ ยังไม่ต้องมีฟุตเทจ เก็บไว้ใช้เอง หรือแบ่งปันให้คนอื่นใช้ก็ได้
              </p>
              <ButtonLink href="/templates/new" className="mt-5">
                สร้างเทมเพลตด้วย AI
              </ButtonLink>
            </div>
            <div className="relative flex flex-wrap items-start gap-4 sm:flex-nowrap">
              <Note tone="lime" tilt={-1.5} className="w-full max-w-[270px] text-[16px]">
                “เทมเพลตรีวิวลิป 3 เฉด สายน่ารัก จังหวะเร็ว จบด้วยชวนกดตะกร้า”
              </Note>
              <ol className="w-full space-y-1.5 rounded-[14px] border border-line bg-white p-4 text-[14px] shadow-object sm:mt-6">
                {[
                  ["ฮุก ยิ้มถือลิปทั้ง 3 แท่ง", "1.6 วิ"],
                  ["สวอชสีที่ 1 บนแขน", "2.4 วิ"],
                  ["สวอชสีที่ 2", "2.4 วิ"],
                  ["สวอชสีที่ 3", "2.4 วิ"],
                  ["ทาจริง เทียบ 3 สี", "3 วิ"],
                  ["ชี้ตะกร้า", "2 วิ"],
                ].map(([label, d], i) => (
                  <li key={label} className="flex items-baseline gap-3">
                    <span className="tnum w-5 text-right text-[12px] text-muted">{i + 1}</span>
                    <span className="flex-1">{label}</span>
                    <span className="tnum text-[12px] text-muted">{d}</span>
                  </li>
                ))}
                <li className="flex items-center gap-2 pt-2 text-[12px] text-muted">
                  <SampleTag /> ช่องถ่ายที่ AI วางจากไอเดียนี้
                </li>
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- hire ---------------- */}
      <section id="safe-pay" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 sm:px-6">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-12 border-t border-line-2 py-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <div>
            <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.1rem]">
                จ้างครีเอเตอร์ <span className="whitespace-nowrap">เงินพักไว้ที่ Safe Pay</span> <span className="whitespace-nowrap">จนคุณได้งาน</span>
              </h2>
            <p className="mt-2 max-w-[58ch] text-ink-2">
              ดูแพ็กเกจ ราคา ผลงาน และรีวิวก่อนจ้าง ครีเอเตอร์ได้เงินเมื่อโพสต์จริงแล้วเท่านั้น
            </p>
            <div className="mt-7">
              <HireList />
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <ButtonLink href="/hire">ค้นหาครีเอเตอร์</ButtonLink>
              <ButtonLink href="/employer/find" variant="line">
                ให้ AI ช่วยหาคนที่เหมาะกับสินค้า
              </ButtonLink>
            </div>
            <p className="mt-3 text-[14px] text-ink-2">
              หรือ{" "}
              <Link href="/employer/jobs/new" className="font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                ลงประกาศงาน
              </Link>{" "}
              แล้วให้ครีเอเตอร์ยื่นข้อเสนอเข้ามา ลงประกาศไม่มีค่าใช้จ่าย
            </p>
            <p className="mt-2 text-[14px] text-ink-2">
              <Link href="/for-brands" className="inline-flex min-h-8 items-center font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                สำหรับแบรนด์และร้านค้า: ราคาและวิธีทำงาน
              </Link>
            </p>
          </div>

          <div className="lg:pt-2">
            <h3 className="text-lg font-semibold">เส้นทางของเงินในหนึ่งออเดอร์</h3>
            <ol className="mt-5">
              {SAFE_PAY.map((s, i) => (
                <li key={s.text} className="grid grid-cols-[28px_1fr] gap-x-3">
                  <span className="flex flex-col items-center">
                    <span className="tnum grid h-7 w-7 place-items-center rounded-full border border-line bg-white text-[13px] font-semibold text-ink">{i + 1}</span>
                    {i < SAFE_PAY.length - 1 && <span className="w-px flex-1 bg-line" />}
                  </span>
                  <span className="pb-6">
                    <span className="text-[12px] font-medium text-muted">{s.who}</span>
                    <span className="block text-[15px] leading-snug">{s.text}</span>
                    {s.note && <span className="mt-0.5 block text-[13px] text-ink-2">{s.note}</span>}
                  </span>
                </li>
              ))}
            </ol>
            <Note tone="white" tilt={-0.8} className="ml-10 max-w-[420px] text-[14px]">
              แลกเบอร์หรือ LINE ได้หลังชำระเงินแล้ว เงินของทั้งสองฝ่ายจะได้อยู่ในความคุ้มครอง
            </Note>
          </div>
        </div>
      </section>

      {/* ---------------- for creators: jobs + memory ---------------- */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-14 border-t border-line-2 py-20 lg:grid-cols-2">
          <div>
            <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.1rem]">แบรนด์กำลังหาครีเอเตอร์อยู่</h2>
            <p className="mt-2 max-w-[52ch] text-ink-2">ยื่นข้อเสนอพร้อมราคาของคุณ เฉพาะเจ้าของประกาศเท่านั้นที่เห็นราคาที่คุณเสนอ</p>
            <div className="mt-6">
              <JobsList />
            </div>
            <p className="mt-4 max-w-[52ch] text-[14px] text-ink-2">
              ยื่นข้อเสนอได้เมื่อมีโปรไฟล์ครีเอเตอร์{" "}
              <Link href="/hub" className="font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                ทำโปรไฟล์ใน Creator Hub
              </Link>{" "}
              ครั้งเดียว ใช้ได้กับทุกงาน
            </p>
          </div>
          <div>
            <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.1rem]">ตัดยิ่งบ่อย Edity ยิ่งตัดได้เหมือนคุณ</h2>
            <p className="mt-2 max-w-[52ch] text-ink-2">
              สไตล์จากคลิปตัวอย่าง คำตอบที่คุณเลือก และสิ่งที่คุณขอให้แก้ ถูกจดไว้เป็นโน้ต คุณเปิดดู แก้ หรือลบได้ทุกข้อ อยากลองแนวใหม่ก็ปิดความจำไว้ชั่วคราวได้
            </p>
            <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-6 sm:max-w-[520px]">
              {MEMORY.map((m) => (
                <Note as="li" key={m.text} tone={m.tone} tilt={m.tilt} className="min-h-[92px]">
                  {m.text}
                </Note>
              ))}
            </ul>
            <p className="mt-4 flex flex-wrap items-center gap-x-2 text-[13.5px] text-ink-2">
              <SampleTag /> โน้ตจริงของคุณอยู่ที่หน้า
              <Link href="/account#memory" className="inline-flex min-h-8 items-center font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                สิ่งที่ AI จำเกี่ยวกับคุณ
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* ---------------- creator hub ---------------- */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-8 border-t border-line-2 py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div>
            <h2 className="text-[1.75rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.1rem]">
              ตัดคลิปเสร็จแล้ว <span className="whitespace-nowrap">รับงานต่อได้ใน Creator Hub</span>
            </h2>
            <p className="mt-2 max-w-[48ch] text-ink-2">ส่งคลิปให้แบรนด์ตรวจ เก็บเงิน และหางานถัดไป ในบัญชีเดียวกับที่ใช้ตัดคลิป เริ่มใช้ฟรี</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
              <ButtonLink href="/hub" variant="line">
                เปิด Creator Hub <ArrowRight size={17} />
              </ButtonLink>
              <Link href="/for-creators" className="inline-flex min-h-10 items-center text-[15px] font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                ดูตัวอย่างและราคา
              </Link>
            </div>
          </div>
          <dl className="divide-y divide-line-2 border-y border-line-2">
            {HUB_ROWS.map(([name, what]) => (
              <div key={name} className="grid gap-x-6 gap-y-0.5 py-3.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="text-[15px] font-semibold">{name}</dt>
                <dd className="text-[15px] text-ink-2">{what}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------------- close ---------------- */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 border-t border-line-2 pb-6 pt-20 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="max-w-[40ch]">
            <h2 className="text-[1.9rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.4rem]">
              <span className="whitespace-nowrap">คลิปต่อไป</span> <span className="whitespace-nowrap">ให้น้อง Edity ตัด</span>
            </h2>
            <p className="mt-2 text-ink-2">ฟุตเทจดิบ 1 ไฟล์ กับคลิปเก่าที่คุณชอบ 1 คลิป แค่นั้นพอ</p>
            <ButtonLink href="/studio" size="lg" className="mt-6">
              เริ่มตัดคลิป <ArrowRight size={18} />
            </ButtonLink>
          </div>
          <div className="relative flex items-end gap-2 justify-self-start md:justify-self-end">
            <Note tone="sky" tilt={-2} className="mb-24 w-[190px] text-[15px]">
              ส่งมาเลย เดี๋ยวตัดให้แบบที่คุณชอบ
            </Note>
            <Image src="/brand/mascot.png" alt="น้อง Edity" width={520} height={508} className="pointer-events-none w-[170px] select-none md:w-[220px]" />
          </div>
        </div>
      </section>
    </>
  );
}
