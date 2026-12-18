"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import type { ChannelClip, ChannelClipInput, ChannelInput, ChannelStats } from "@/lib/api/types";
import { useChecks } from "@/lib/util/checks";
import { thaiDay } from "@/lib/util/format";
import { useSubmit } from "@/lib/util/use-submit";
import { Button } from "@/components/ui/Button";
import { Field, focusFirstInvalid, inputClass, NumberInput } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";

type Saved = (s: ChannelStats) => void;
const num = (v: string) => (v === "" ? undefined : Number(v));
const text = (n: number | undefined) => (n === undefined ? "" : String(n));

/** the three numbers on a TikTok profile, and which profile they are from */
export function NumbersForm({ stats, onSaved, submit }: { stats: ChannelStats; onSaved: Saved; submit: string }) {
  const [account, setAccount] = useState(stats.url ?? stats.profile?.url ?? "");
  const [f, setF] = useState({ followers: text(stats.latest?.followers ?? stats.profile?.followers), likes: text(stats.latest?.likes), videos: text(stats.latest?.videos) });
  const save = useSubmit();
  const c = useChecks({
    account: !account.trim() ? "ใส่ลิงก์โปรไฟล์หรือชื่อบัญชี" : null,
    followers: !f.followers ? "ใส่จำนวนผู้ติดตาม" : null,
  });
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    c.showAll();
    if (!c.ok) return focusFirstInvalid(e.currentTarget);
    const body: ChannelInput = { account: account.trim(), followers: num(f.followers), likes: num(f.likes), videos: num(f.videos) };
    let now: ChannelStats | undefined;
    void save.run(async () => (now = await api<ChannelStats>("/v1/hub/channel", { method: "PUT", body }))).then((ok) => ok && now && onSaved(now));
  };
  return (
    <form onSubmit={send} className="grid gap-5" noValidate>
      <Field label="ลิงก์โปรไฟล์ TikTok หรือชื่อบัญชี" {...c.field("account")}>
        <input {...c.input("account")} value={account} onChange={(e) => setAccount(e.target.value)} maxLength={300} className={inputClass} placeholder="tiktok.com/@name" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      </Field>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-3">
        <Field label="ผู้ติดตาม" {...c.field("followers")}>
          <NumberInput {...c.input("followers")} value={f.followers} onChange={(followers) => setF({ ...f, followers })} suffix="คน" />
        </Field>
        <Field label="ถูกใจทั้งหมด" optional>
          <NumberInput value={f.likes} onChange={(likes) => setF({ ...f, likes })} />
        </Field>
        <Field label="จำนวนคลิป" optional>
          <NumberInput value={f.videos} onChange={(videos) => setF({ ...f, videos })} />
        </Field>
      </div>
      <Problem>{save.error}</Problem>
      <Button type="submit" {...save.button} className="justify-self-start max-sm:w-full">
        {submit}
      </Button>
    </form>
  );
}

const COUNTS = [
  ["views", "ยอดดู"],
  ["likes", "ถูกใจ"],
  ["comments", "ความคิดเห็น"],
  ["shares", "แชร์"],
] as const;

/** a clip by its link. `clip` changes the numbers of one that is there */
export function ClipForm({ clip, onSaved, onClose, onDelete }: { clip?: ChannelClip; onSaved: Saved; onClose: () => void; onDelete?: () => void }) {
  const [url, setUrl] = useState(clip?.url ?? "");
  const [title, setTitle] = useState(clip?.title ?? "");
  const [postedAt, setPostedAt] = useState(clip?.postedAt ? thaiDay(clip.postedAt) : "");
  const [today] = useState(() => thaiDay(Date.now()));
  const [n, setN] = useState({ views: text(clip?.views), likes: text(clip?.likes), comments: text(clip?.comments), shares: text(clip?.shares) });
  const save = useSubmit();
  const c = useChecks({
    url: !url.trim() ? "วางลิงก์คลิปก่อน" : !/tiktok\.com\//i.test(url) ? "ใส่ลิงก์ของคลิปใน TikTok" : null,
    views: !n.views ? "ใส่ยอดดู" : null,
  });
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    c.showAll();
    if (!c.ok) return focusFirstInvalid(e.currentTarget);
    const body: ChannelClipInput = { url: url.trim(), title: title.trim() || undefined, postedAt: postedAt || undefined, views: num(n.views), likes: num(n.likes), comments: num(n.comments), shares: num(n.shares) };
    let now: ChannelStats | undefined;
    void save.run(async () => (now = await api<ChannelStats>("/v1/hub/channel/clips", { method: "PUT", body }))).then((ok) => {
      if (!ok || !now) return;
      onSaved(now);
      onClose();
    });
  };
  return (
    <Modal
      title={clip ? "แก้ตัวเลขของคลิป" : "เพิ่มคลิป"}
      sub={clip ? undefined : "ดูตัวเลขได้ในแอป TikTok ที่หน้าคลิปของคุณ"}
      onClose={onClose}
      busy={save.busy}
      footer={
        <>
          {onDelete && (
            <Button variant="danger" onClick={onDelete} disabled={save.busy} className="sm:mr-auto">
              ลบคลิปนี้
            </Button>
          )}
          <Button type="submit" form="clip-form" {...save.button}>
            {clip ? "บันทึก" : "เพิ่มคลิป"}
          </Button>
        </>
      }
    >
      <form id="clip-form" onSubmit={send} className="grid gap-5" noValidate>
        {!clip && (
          <Field label="ลิงก์คลิป" {...c.field("url")}>
            <input {...c.input("url")} autoFocus value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} className={inputClass} placeholder="https://www.tiktok.com/@name/video/…" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-x-3 gap-y-5">
          {COUNTS.map(([k, label]) => (
            <Field key={k} label={label} optional={k !== "views"} {...(k === "views" ? c.field("views") : {})}>
              <NumberInput {...(k === "views" ? c.input("views") : {})} value={n[k]} onChange={(v) => setN((s) => ({ ...s, [k]: v }))} />
            </Field>
          ))}
        </div>
        <Field label="ชื่อคลิป" hint="เว้นไว้ได้ Edity อ่านจากลิงก์ให้" optional>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} className={inputClass} />
        </Field>
        <Field label="วันที่โพสต์" optional>
          <input type="date" value={postedAt} onChange={(e) => setPostedAt(e.target.value)} max={today} className={inputClass} />
        </Field>
        <Problem>{save.error}</Problem>
      </form>
    </Modal>
  );
}
