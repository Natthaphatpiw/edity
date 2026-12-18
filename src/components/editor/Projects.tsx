"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { LogIn, Plus, Trash2 } from "lucide-react";
import { signInHref } from "@/lib/api/client";
import { clock, cn, thDate } from "@/lib/util/format";
import { fileSize } from "@/lib/market/labels";
import { useSubmit } from "@/lib/util/use-submit";
import { useEditor } from "@/lib/editor/store";
import { currentDraft, getBlob } from "@/lib/editor/persist";
import { refreshCards, useProjects, type ProjectCard } from "@/lib/editor/projects";
import { deleteProject, openHeldProject, setKeepFiles, startProject, syncProjects } from "@/lib/editor/cloud";
import { Modal, Problem, Progress } from "@/components/workspace/Modal";
import { Field, inputClass, Switch } from "@/components/workspace/form";
import { Button } from "@/components/ui/Button";
import { Duo } from "@/components/ui/Duo";
import { HoldButton } from "@/components/ui/HoldButton";
import { ListSkeleton } from "@/components/ui/Skeleton";
import { IconButton } from "./ui";

type Busy = { to: "account" | "device"; pct: number } | undefined;

/** where a project is kept and how far that has come, in a few words */
export function standing(c: ProjectCard, busy: Busy, sync: "off" | "going" | "done" | "offline", max?: number): { text: string; bad?: boolean } {
  if (busy) return { text: busy.to === "account" ? `กำลังอัปโหลดไฟล์ ${busy.pct}%` : `กำลังโหลดไฟล์ ${busy.pct}%` };
  if (c.here && c.gaps) return { text: `ไฟล์ยังไม่ครบ ขาด ${c.gaps} ไฟล์`, bad: true };
  if (sync === "off") return { text: "อยู่ในเครื่องนี้" };
  if (!c.here) return { text: c.device ? `ตัดล่าสุดบน ${c.device.replace("เว็บบน ", "")}` : "อยู่ในบัญชี" };
  if (c.stay === "plan") return { text: max ? `อยู่ในเครื่องนี้ บัญชีเก็บครบ ${max} โปรเจกต์แล้ว` : "อยู่ในเครื่องนี้" };
  if (c.stay === "big") return { text: "อยู่ในเครื่องนี้ โปรเจกต์ใหญ่เกินที่บัญชีเก็บได้" };
  if (sync === "offline" && c.dirty) return { text: "อยู่ในเครื่องนี้ รอเชื่อมต่อ" };
  if (c.dirty) return { text: c.kept || sync === "going" ? "กำลังซิงก์" : "อยู่ในเครื่องนี้" };
  if (!c.kept) return { text: "อยู่ในเครื่องนี้" };
  if (c.stay === "storage") return { text: "ซิงก์แล้ว แต่พื้นที่ไม่พอเก็บไฟล์", bad: true };
  return { text: c.keepFiles && c.filesKept < c.files ? "ซิงก์แล้ว ไฟล์ยังขึ้นไม่ครบ" : "ซิงก์แล้ว" };
}

/** the line under the project's name in the editor */
export function useStanding(): string | null {
  const id = useEditor((s) => s.project.id);
  const card = useProjects((s) => s.cards?.find((c) => c.id === id));
  const busy = useProjects((s) => s.busy[id]);
  const sync = useProjects((s) => s.sync);
  return card && sync !== "off" ? standing(card, busy, sync).text : null;
}

/** every project of this person: open one, start one, delete one, and choose which keep their files in the account */
export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const open = useEditor((s) => s.project.id);
  const { cards, busy, sync, max } = useProjects();
  const [dropping, setDropping] = useState<ProjectCard | null>(null);
  const go = useSubmit();
  const drop = useSubmit();
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    void refreshCards();
    void syncProjects();
  }, []);

  const here = cards?.find((c) => c.id === open);
  const others = cards?.filter((c) => c.id !== open) ?? [];
  const kept = cards?.filter((c) => c.kept).length ?? 0;
  const take = async (id: string) => {
    setOpening(id);
    if (await go.run(() => openHeldProject(id), "leave")) onClose();
    setOpening(null);
  };

  return (
    <>
      <Modal
        title="โปรเจกต์ของฉัน"
        sub={sync === "off" ? "เก็บในเบราว์เซอร์นี้" : max ? `อยู่ในบัญชี ${kept} จาก ${max} โปรเจกต์` : "ซิงก์กับบัญชีของคุณ"}
        onClose={onClose}
        footer={
          <Button onClick={() => void go.run(startProject, "leave").then((ok) => ok && onClose())} disabled={go.busy}>
            <Plus size={18} aria-hidden /> เริ่มโปรเจกต์ใหม่
          </Button>
        }
      >
        {sync === "off" && (
          <p className="mb-4 rounded-2xl bg-note-sky px-4 py-3 text-sm text-sky-ink">
            เข้าสู่ระบบแล้วโปรเจกต์ใหม่จะซิงก์เข้าบัญชี เปิดต่อบนมือถือหรือเครื่องอื่นได้
            <Link href={signInHref("/editor")} className="mt-1 flex min-h-11 items-center gap-1.5 font-semibold underline-offset-4 hover:underline">
              <LogIn size={15} aria-hidden /> เข้าสู่ระบบหรือสมัครฟรี
            </Link>
          </p>
        )}
        <Problem className="mb-4">{go.error}</Problem>
        {here && <OpenProject card={here} busy={busy[here.id]} state={standing(here, busy[here.id], sync, max)} />}
        {!cards && <ListSkeleton rows={3} />}
        {others.length > 0 && (
          <>
            {here && <h3 className="mb-1 mt-6 text-base font-semibold">โปรเจกต์อื่น</h3>}
            <ul className="-mx-2">
              {others.map((c) => {
                const s = standing(c, busy[c.id], sync, max);
                return (
                  <li key={c.id} className="flex items-center gap-1">
                    <button type="button" onClick={() => void take(c.id)} disabled={go.busy} aria-busy={opening === c.id || undefined} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl p-2 text-left transition-colors hover:bg-n-100 disabled:opacity-60">
                      <Line card={c} state={s} now={opening === c.id ? "กำลังเปิด" : undefined} />
                    </button>
                    <IconButton label={`ลบ ${c.name}`} onClick={() => setDropping(c)} className="!h-11 !min-w-11 text-bad hover:text-bad">
                      <Trash2 size={17} aria-hidden />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {cards?.length === 0 && (
          <div className="flex flex-col items-center px-4 py-8 text-center">
            <Duo name="folder" size={34} />
            <p className="mt-3 font-medium">ยังไม่มีโปรเจกต์</p>
            <p className="mt-1 text-sm text-ink-2">ใส่คลิปในห้องตัดต่อ แล้วงานจะเก็บไว้ให้เองที่นี่</p>
          </div>
        )}
      </Modal>
      {dropping && (
        <Modal
          title="ลบโปรเจกต์นี้"
          busy={drop.busy}
          onClose={() => setDropping(null)}
          footer={
            <>
              <Button variant="quiet" onClick={() => setDropping(null)} disabled={drop.busy}>
                เก็บไว้
              </Button>
              <HoldButton size="md" busy={drop.busy} onConfirm={() => drop.run(() => deleteProject(dropping.id)).then((ok) => ok && setDropping(null))}>
                กดค้างเพื่อลบโปรเจกต์
              </HoldButton>
            </>
          }
        >
          <p className="text-base text-n-700">
            “{dropping.name || "ยังไม่ตั้งชื่อ"}” และไฟล์ที่ใช้ในโปรเจกต์นี้อย่างเดียวจะถูกลบ{dropping.kept ? "จากบัญชีและทุกเครื่อง" : "จากเครื่องนี้"} เอากลับมาไม่ได้
          </p>
          <Problem className="mt-4">{drop.error}</Problem>
        </Modal>
      )}
    </>
  );
}

function Line({ card, state, now }: { card: ProjectCard; state: { text: string; bad?: boolean }; now?: ReactNode }) {
  return (
    <>
      <span className="grid h-17 w-13 shrink-0 place-items-center overflow-clip rounded-xl bg-n-100">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL */}
        {card.thumb ? <img src={card.thumb} alt="" className="size-full object-cover" /> : <Duo name="scissors" size={22} className="opacity-50" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words font-medium">{card.name || "ยังไม่ตั้งชื่อ"}</span>
        <span className="tnum mt-0.5 block text-sm text-ink-2">
          ยาว {clock(card.duration)} แก้ล่าสุด {thDate(new Date(card.changed).toISOString(), true)}
        </span>
        <span className={cn("tnum block text-sm", state.bad ? "font-medium text-bad" : "text-ink-2")}>{now ?? state.text}</span>
      </span>
    </>
  );
}

/** the one on screen: its name, how it stands, and whether its footage goes to the account too */
function OpenProject({ card, busy, state }: { card: ProjectCard; busy: Busy; state: { text: string; bad?: boolean } }) {
  const name = useEditor((s) => s.project.name);
  const off = useProjects((s) => s.sync === "off");
  const [bytes, setBytes] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const scope = currentDraft();
    const ids = useEditor.getState().project.assets.filter((a) => a.source === "upload").map((a) => a.id);
    void Promise.all(ids.map((id) => getBlob(id, scope))).then((all) => live && setBytes(all.reduce((s, b) => s + (b?.size ?? 0), 0)));
    return () => {
      live = false;
    };
  }, [card.files, card.gaps]);
  const size = bytes ? ` ${fileSize(bytes)}` : "";
  return (
    <section aria-label="โปรเจกต์ที่เปิดอยู่" className="rounded-2xl bg-n-50 p-4">
      <Field label="โปรเจกต์ที่เปิดอยู่">
        <input value={name} maxLength={80} onChange={(e) => useEditor.setState((s) => ({ project: { ...s.project, name: e.target.value } }))} className={inputClass} />
      </Field>
      {busy ? (
        <div className="mt-3">
          <Progress pct={busy.pct} label={busy.to === "account" ? "กำลังอัปโหลดไฟล์เข้าบัญชี" : "กำลังโหลดไฟล์จากบัญชี"} />
        </div>
      ) : (
        <p className={cn("mt-2 text-sm", state.bad ? "font-medium text-bad" : "text-ink-2")}>{state.text}</p>
      )}
      {(card.stay === "plan" || card.stay === "storage") && (
        <Link href="/hub/plan" className="inline-flex min-h-11 items-center text-sm font-medium text-sky-deep hover:text-ink hover:underline">
          ดูแพ็กเกจที่เก็บได้มากกว่านี้
        </Link>
      )}
      {!off && card.files > 0 && card.stay !== "plan" && card.stay !== "big" && (
        <Switch
          className="mt-3 border-t border-line-2 pt-3"
          checked={card.keepFiles}
          onChange={(v) => void setKeepFiles(card.id, v)}
          label="เก็บไฟล์บนคลาวด์"
          sub={card.keepFiles ? `วิดีโอ รูป และเสียง${size} เปิดต่อบนเครื่องอื่นได้ครบ นับในพื้นที่ของบัญชี` : `ซิงก์เฉพาะไทม์ไลน์ เครื่องอื่นต้องเลือกไฟล์ใส่เอง${size ? ` ไฟล์รวม${size}` : ""}`}
        />
      )}
    </section>
  );
}
