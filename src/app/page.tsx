import Link from "next/link";
import {
  ArrowRight,
  AudioLines,
  Captions,
  Clapperboard,
  Film,
  Music2,
  Scissors,
  Type,
  Wand2,
  ZoomIn,
  Download,
  ShieldCheck,
  UploadCloud,
  SlidersHorizontal,
  PlayCircle,
} from "lucide-react";
import { BRAND } from "@/lib/brand";
import { QuickStudio } from "@/components/quick/QuickStudio";

const SIMPLE_STEPS = [
  {
    icon: UploadCloud,
    title: "อัปโหลดคลิปดิบ",
    body: "เลือกไฟล์จากเครื่อง จะคลิปเดียวหรือหลายคลิปก็ได้ ไม่ต้องเตรียมอะไรก่อน",
  },
  {
    icon: SlidersHorizontal,
    title: "บอกสไตล์ที่ต้องการ",
    body: "พิมพ์สั้นๆ หรือเลือกสไตล์ที่ใช่ แล้วปล่อยให้ระบบจัดการให้ทั้งหมด",
  },
  {
    icon: PlayCircle,
    title: "ได้คลิปพร้อมโพสต์",
    body: "ดาวน์โหลดไฟล์ MP4 ไปลงได้ทันที หรือกดปรับละเอียดต่อได้ทุกจุดใน Editor",
  },
];

const FEATURES = [
  { icon: Scissors, title: "ตัดช่วงเงียบอัจฉริยะ", body: "ตัดเฉพาะเงียบที่ไม่จำเป็น เก็บช่วงที่ตั้งใจเงียบเพื่อโชว์ของ" },
  { icon: Captions, title: "ซับไทยขาวขอบดำ", body: "อ่านง่ายตอนปิดเสียง เน้นคำสำคัญเป็นสี วางพ้นหน้าและเซฟโซน" },
  { icon: Type, title: "เฮดไลน์ + ป้ายราคา", body: "ฮุก 2 วินาทีแรก ป้ายราคา และ CTA กดตะกร้า ในสไตล์ที่เลือก" },
  { icon: AudioLines, title: "เสียงเอฟเฟกต์", body: "วูบ ป๊อป ติ๊ง ตึ่ง วางตรงจังหวะตัดและตอนโชว์สินค้า" },
  { icon: Music2, title: "เพลงประกอบ", body: "เลือกตามอารมณ์คลิป ลดเสียงเพลงอัตโนมัติตอนพูด" },
  { icon: ZoomIn, title: "ซูมเน้น (punch-in)", body: "ซูมเข้าตอนพูดประโยคเด็ด ให้คลิปไม่นิ่ง" },
  { icon: Wand2, title: "ทรานสิชัน + ฟิลเตอร์", body: "แฟลช ซูม สไลด์ เฟด และฟิลเตอร์โทนอุ่น/ใส/วินเทจ" },
  { icon: Download, title: "Export MP4 ในเบราว์เซอร์", body: "9:16 1080p พร้อมโพสต์ TikTok · Lemon8 · Reels · Shorts" },
];

const EDITOR_TOOLS = [
  "ตัด / แยก / ย้าย / ลบแบบ ripple",
  "หลายแทร็ก วิดีโอ ภาพ ข้อความ เสียง",
  "ตัดหัวท้ายคลิป ปรับความเร็ว",
  "ข้อความ: ฟอนต์ไทย สี ขอบ พื้นหลัง เงา",
  "ซับอัตโนมัติ + แก้ไขทีละบรรทัด",
  "สติกเกอร์ อีโมจิ",
  "แอนิเมชันเข้า/ออก ทรานสิชัน",
  "ฟิลเตอร์ ปรับแสง สี ความคม",
  "ระดับเสียง เฟดเข้า/ออก ปิดเสียง",
  "สัดส่วน 9:16 · 1:1 · 4:5 · 16:9",
  "Undo / Redo · คีย์ลัด · Snap",
  "บันทึกโปรเจกต์อัตโนมัติ",
];

const STYLES = [
  { name: "วัยรุ่น เร็ว ปัง", tone: "bg-lime", desc: "ตัดเงียบเข้ม · ซับตัวใหญ่ · SFX ถี่ · ซูมบ่อย", sample: "หอมติดทน 8 ชม. จริงดิ?!" },
  { name: "มินิมอล Lemon8", tone: "bg-pink", desc: "จังหวะช้าลง · ฟอนต์ลายมือ · พาสเทล", sample: "กลิ่นที่ใส่แล้วมีคนถาม" },
  { name: "ขายของ TikTok Shop", tone: "bg-sky", desc: "ฮุกราคา · ป้ายโปร · CTA กดตะกร้า", sample: "ลดเหลือ 290.- วันนี้วันเดียว" },
  { name: "รีวิวจริงใจ", tone: "bg-lilac", desc: "เก็บจังหวะพูด · ซับสะอาด · เพลงเบา", sample: "ใช้มา 2 อาทิตย์ บอกตรง ๆ" },
];

export default function Home() {
  return (
    <div className="bg-paper text-ink">
      {/* NAV */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-extrabold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-ink text-lime">
              <Clapperboard size={18} />
            </span>
            {BRAND.name}
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-ink-2 md:flex">
            <a href="#how" className="hover:text-ink">วิธีใช้งาน</a>
            <a href="#features" className="hover:text-ink">ฟีเจอร์</a>
            <a href="#styles" className="hover:text-ink">สไตล์</a>
            <a href="#editor" className="hover:text-ink">ตัดต่อเอง</a>
          </nav>
          <Link
            href="/editor"
            className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-black"
          >
            ตัดต่อเอง (Editor) <ArrowRight size={16} />
          </Link>
        </div>
      </header>

      {/* HERO = the tool itself: upload → prompt → video */}
      <QuickStudio />

      {/* PLATFORMS */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-3 px-4 py-6 text-sm font-semibold text-ink-2">
          <span className="text-xs font-normal">ทำคลิปลง</span>
          {["TikTok", "Lemon8", "Instagram Reels", "YouTube Shorts", "Facebook", "Shopee Video"].map((p) => (
            <span key={p}>{p}</span>
          ))}
        </div>
      </section>

      {/* HOW */}
      <section id="how" className="mx-auto max-w-6xl px-4 py-20">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-lime-deep">วิธีใช้งาน</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">ฟุตเทจดิบ 1 คลิป กลายเป็นงานพร้อมโพสต์ใน 3 ขั้นตอน</h2>
          <p className="mt-3 text-ink-2">
            ไม่ต้องตั้งค่าซับซ้อน ไม่ต้องนั่งตัดเองทุกเฟรม แค่ส่งคลิปและบอกฟีลที่ต้องการ แล้วรอรับงานพร้อมปรับต่อได้ทุกจุด
          </p>
        </div>
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {SIMPLE_STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-3xl border border-line bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-ink text-lime">
                  <s.icon size={20} />
                </span>
                <span className="text-xs font-bold tabular-nums text-ink-2">0{i + 1}</span>
              </div>
              <h3 className="mt-4 text-base font-bold">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* FEATURES */}
      <section id="features" className="bg-white py-20">
        <div className="mx-auto max-w-6xl px-4">
          <p className="text-sm font-semibold text-lime-deep">สิ่งที่ทำได้</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">งานซ้ำ ๆ ให้ AI ทำ เวลาที่เหลือไปคิดคอนเทนต์</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-3xl border border-line bg-paper p-5">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-lime/70">
                  <f.icon size={20} />
                </span>
                <h3 className="mt-4 font-bold">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* STYLES */}
      <section id="styles" className="mx-auto max-w-6xl px-4 py-20">
        <p className="text-sm font-semibold text-lime-deep">สไตล์สำเร็จรูป</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">เลือกสไตล์ หรือพิมพ์บอกเองก็ได้</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STYLES.map((s) => (
            <div key={s.name} className="overflow-hidden rounded-3xl border border-line bg-white">
              <div className={`${s.tone} grid aspect-[4/3] place-items-center p-4`}>
                <span className="rounded-xl bg-white/90 px-3 py-2 text-center text-base font-extrabold shadow-sm">
                  {s.sample}
                </span>
              </div>
              <div className="p-4">
                <h3 className="font-bold">{s.name}</h3>
                <p className="mt-1 text-sm text-ink-2">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* EDITOR */}
      <section id="editor" className="bg-ink py-20 text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 md:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-lime">ตัดต่อเอง</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">Editor ครบแบบที่คุ้นมือ</h2>
            <p className="mt-3 text-white/70">
              ไทม์ไลน์หลายแทร็ก พรีวิวแบบเรียลไทม์ และ export ในเบราว์เซอร์ — ทุกอย่างที่ AI ทำ คุณทำเองได้ด้วยมือ
            </p>
            <Link
              href="/editor"
              className="mt-8 inline-flex items-center gap-2 rounded-full bg-lime px-6 py-3 font-bold text-ink hover:brightness-95"
            >
              <Film size={18} /> เปิด Editor
            </Link>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {EDITOR_TOOLS.map((t) => (
              <li key={t} className="flex items-start gap-2 rounded-2xl bg-white/5 px-4 py-3 text-sm">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-lime" /> {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 py-20 text-center">
        <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">คลิปถัดไป ให้ AI ช่วยตัด</h2>
        <p className="mt-3 text-ink-2">ฟุตเทจดิบ 1 ไฟล์ + 1 ประโยค = คลิปพร้อมโพสต์ ที่ยังแก้ได้ทุกชิ้น</p>
        <Link
          href="/editor"
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-ink px-7 py-3.5 font-bold text-white hover:bg-black"
        >
          เริ่มตัดต่อเลย <ArrowRight size={18} />
        </Link>
      </section>

      <footer className="border-t border-line py-8 text-center text-xs text-ink-2">
        © {BRAND.name} · ฟอนต์ไทยทั้งหมดเป็น Open Font License · เสียงเอฟเฟกต์และเพลงในคลังปลอดลิขสิทธิ์ ใช้เชิงพาณิชย์ได้
      </footer>
    </div>
  );
}
