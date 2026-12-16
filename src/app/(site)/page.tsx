import Link from "next/link";
import { HomeDesk } from "@/components/home/HomeDesk";
import { HirePeople, JobsList, TemplatesRack, ToolGrid } from "@/components/home/Sections";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, MoreLink } from "@/components/ui/Card";
import { Note } from "@/components/ui/Note";
import { SampleTag } from "@/components/ui/Marks";
import { SkyTop } from "@/components/ui/SkyTop";
import { FEES } from "@/lib/api/types";
import { baht } from "@/lib/util/format";

/** one order followed through Safe Pay, worked out from the fees the server charges */
const SAMPLE_PRICE = 3500;
const SAFE_PAY = [
  { when: "วันที่จ้าง", text: `คุณจ่ายราคาแพ็กเกจบวกค่าบริการ ${FEES.buyerPct}% เงินเข้า Safe Pay ยังไม่ถึงครีเอเตอร์`, amount: SAMPLE_PRICE * (1 + FEES.buyerPct / 100) },
  { when: "ส่งร่าง", text: `ครีเอเตอร์ส่งคลิปให้ตรวจ คุณอนุมัติหรือขอแก้ ถ้าเงียบเกิน ${FEES.autoApproveHours} ชม. ระบบอนุมัติให้` },
  { when: "โพสต์จริงแล้ว", text: `Edity เช็กลิงก์โพสต์ แล้วปล่อยเงินให้ครีเอเตอร์ หักค่าบริการ ${FEES.creatorPct}%`, amount: SAMPLE_PRICE * (1 - FEES.creatorPct / 100) },
];

const MEMORY = ["ชอบซับขาวขอบดำ ไม่ใส่กล่อง", "เคยขอให้เพลงเบาลง 3 ครั้ง", "เสียงป๊อปเฉพาะหัวข้อ ไม่เอาทุกคำ"];

/** the shot list the maker laid out for one idea, by the second each shot starts */
const SHOTS = [
  ["0:00", "ฮุก ยิ้มถือลิปทั้ง 3 แท่ง"],
  ["0:02", "สวอชสีที่ 1 บนแขน"],
  ["0:04", "สวอชสีที่ 2"],
  ["0:06", "สวอชสีที่ 3"],
  ["0:09", "ทาจริง เทียบ 3 สี"],
  ["0:12", "ชี้ตะกร้า"],
];

const LINK = "font-medium text-sky-deep hover:text-ink hover:underline";

export default function Home() {
  return (
    <>
      <SkyTop tall />
      <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-4 pb-6 pt-8 md:gap-5 md:pt-12 short:pt-5">
        <HomeDesk />
        <ToolGrid />

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_356px]">
          <Card aria-labelledby="home-jobs">
            <CardHead id="home-jobs" title="งานใหม่จากแบรนด์" action={<MoreLink href="/jobs" />} />
            <JobsList />
          </Card>
          <Card tone="sky" aria-labelledby="home-hire" className="flex flex-col">
            <CardHead id="home-hire" title="หาครีเอเตอร์มาทำคลิป" />
            <p className="mt-1 text-sm text-n-700">ค้นตามประเภทและงบ จ่ายแล้วเงินพักไว้จนกว่างานจะผ่าน</p>
            <HirePeople />
            <div className="mt-auto pt-5">
              <ButtonLink href="/hire" size="lg" className="w-full">
                จ้างครีเอเตอร์
              </ButtonLink>
            </div>
          </Card>
        </div>

        <section aria-labelledby="home-tpl" className="pt-3">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 id="home-tpl" className="text-xl font-semibold">
              หยิบเทมเพลตไปใช้
            </h2>
            <MoreLink href="/templates" />
          </div>
          <TemplatesRack />
        </section>

        <Card className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-12 gap-y-6 md:grid-cols-2" aria-labelledby="home-idea">
          <div>
            <h2 id="home-idea" className="text-2xl font-semibold">
              <span className="inline-block">นึกออกแค่ในหัว</span> <span className="inline-block">ก็ให้ AI วางเทมเพลตให้</span>
            </h2>
            <p className="mt-2 max-w-[48ch] text-ink-2">พิมพ์ไอเดียสั้น ๆ ได้ช่องถ่าย ข้อความ เสียงเอฟเฟกต์ และเพลงกลับมาครบ ยังไม่ต้องมีฟุตเทจ</p>
            <ButtonLink href="/templates/new" variant="line" className="mt-5">
              สร้างเทมเพลตด้วย AI
            </ButtonLink>
          </div>
          <div className="rounded-2xl bg-n-100 p-4 sm:p-5">
            <p className="ml-auto w-fit max-w-[34ch] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm text-white">เทมเพลตรีวิวลิป 3 เฉด สายน่ารัก จังหวะเร็ว จบด้วยชวนกดตะกร้า</p>
            <ol className="mt-3 text-sm">
              {SHOTS.map(([at, label]) => (
                <li key={at} className="flex gap-4 py-1.5">
                  <span className="tnum w-9 shrink-0 text-ink-2">{at}</span>
                  {label}
                </li>
              ))}
            </ol>
            <SampleTag className="mt-2 !bg-white" />
          </div>
        </Card>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_356px]">
          <Card id="safe-pay" className="scroll-mt-28" aria-labelledby="home-pay">
            <h2 id="home-pay" className="text-2xl font-semibold">
              จ้างคลิปละ {baht(SAMPLE_PRICE)} เงินไปอยู่ตรงไหนบ้าง
            </h2>
            <dl className="mt-3 divide-y divide-line-2">
              {SAFE_PAY.map((s) => (
                <div key={s.when} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 py-4 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto]">
                  <dt className="font-medium">{s.when}</dt>
                  <dd className="text-sm text-ink-2 max-sm:order-3 max-sm:col-span-2 max-sm:mt-1 sm:pt-0.5">{s.text}</dd>
                  <dd className="tnum text-right text-lg font-semibold">{s.amount ? baht(s.amount) : ""}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-1 text-sm text-ink-2">
              แลกเบอร์หรือ LINE ได้หลังชำระเงิน ดู{" "}
              <Link href="/for-brands" className={LINK}>
                ราคาและวิธีทำงานสำหรับแบรนด์
              </Link>{" "}
              หรือ{" "}
              <Link href="/employer/jobs/new" className={LINK}>
                ลงประกาศงานฟรี
              </Link>
            </p>
          </Card>
          <Card aria-labelledby="home-memory">
            <h2 id="home-memory" className="text-xl font-semibold">
              ตัดยิ่งบ่อย ยิ่งเหมือนคุณ
            </h2>
            <p className="mt-1 text-sm text-ink-2">สิ่งที่คุณเลือกและขอให้แก้ถูกจดไว้ เปิดดู แก้ หรือลบได้ตลอด</p>
            <ul className="mt-4 grid gap-2">
              {MEMORY.map((m) => (
                <Note as="li" key={m} className="!py-2.5 text-sm">
                  {m}
                </Note>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between gap-3">
              <SampleTag />
              <MoreLink href="/account#memory">สิ่งที่ AI จำ</MoreLink>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
