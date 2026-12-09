"use client";

import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { exportProject, type ExportResult, type ExportSettings } from "@/lib/editor/export";
import { ASPECT_SIZES } from "@/lib/editor/types";
import { projectDuration } from "@/lib/editor/ops";
import { FONT_FAMILIES, ensureVideoFonts } from "./fonts-client";
import { cx, fmtTime } from "./ui";

const RES = [
  { id: "1080", label: "1080p", scale: 1 },
  { id: "720", label: "720p", scale: 2 / 3 },
] as const;

export function ExportDialog() {
  const open = useEditor((s) => s.exportOpen);
  const setOpen = useEditor((s) => s.setExportOpen);
  const project = useEditor((s) => s.project);
  const [res, setRes] = useState<(typeof RES)[number]["id"]>("1080");
  const [fps, setFps] = useState(30);
  const [quality, setQuality] = useState<ExportSettings["quality"]>("high");
  const [state, setState] = useState<{ phase: "idle" | "running" | "done" | "error"; p: number; label: string; error?: string }>({ phase: "idle", p: 0, label: "" });
  const [out, setOut] = useState<{ url: string; r: ExportResult } | null>(null);
  const acRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) acRef.current?.abort();
  }, [open]);
  const close = () => {
    acRef.current?.abort();
    setOpen(false);
    setState({ phase: "idle", p: 0, label: "" });
    setOut(null);
  };
  useEffect(() => () => void (out && URL.revokeObjectURL(out.url)), [out]);

  if (!open) return null;
  const size = ASPECT_SIZES[project.aspectRatio];
  const scale = RES.find((r) => r.id === res)!.scale;
  const even = (n: number) => Math.round(n / 2) * 2;
  const W = even(size.w * scale);
  const H = even(size.h * scale);
  const dur = projectDuration(project);

  const start = async () => {
    useEditor.getState().setPlaying(false);
    const ac = new AbortController();
    acRef.current = ac;
    setOut(null);
    setState({ phase: "running", p: 0, label: "เตรียมฟอนต์…" });
    try {
      await ensureVideoFonts();
      const r = await exportProject(project, { width: W, height: H, fps, quality }, FONT_FAMILIES, (p, label) => setState({ phase: "running", p, label }), ac.signal);
      setOut({ url: URL.createObjectURL(r.blob), r });
      setState({ phase: "done", p: 1, label: "เสร็จแล้ว" });
    } catch (e) {
      const err = e as Error;
      setState({ phase: err.name === "AbortError" ? "idle" : "error", p: 0, label: "", error: err.message });
    }
  };

  const filename = `${project.name || "edity"}-${project.aspectRatio.replace(":", "x")}-${res}p.${out?.r.ext ?? "mp4"}`;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal aria-label="ส่งออกวิดีโอ">
      <div className="ed-scroll max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-ed-line bg-ed-panel p-4 text-ed-text shadow-2xl sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">ส่งออกวิดีโอ</h2>
          <button type="button" aria-label="ปิด" onClick={close} className="rounded-lg p-1 hover:bg-white/10">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <Field label="ความละเอียด">
            {RES.map((r) => (
              <Pill key={r.id} on={res === r.id} onClick={() => setRes(r.id)} disabled={state.phase === "running"}>
                {r.label}
              </Pill>
            ))}
          </Field>
          <Field label="เฟรมเรต">
            {[24, 30, 60].map((f) => (
              <Pill key={f} on={fps === f} onClick={() => setFps(f)} disabled={state.phase === "running"}>
                {f} fps
              </Pill>
            ))}
          </Field>
          <Field label="คุณภาพ">
            <Pill on={quality === "high"} onClick={() => setQuality("high")} disabled={state.phase === "running"}>
              สูง (แนะนำสำหรับ TikTok)
            </Pill>
            <Pill on={quality === "medium"} onClick={() => setQuality("medium")} disabled={state.phase === "running"}>
              ไฟล์เล็ก
            </Pill>
          </Field>
          <p className="text-xs text-ed-muted">
            {W}×{H} · {project.aspectRatio} · ยาว {fmtTime(dur)} · เรนเดอร์ในเบราว์เซอร์ของคุณ (ไม่อัปโหลดไฟล์)
          </p>
        </div>

        {state.phase === "running" && (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs text-ed-muted">
              <span>{state.label}</span>
              <span>{Math.round(state.p * 100)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-ed-accent transition-[width]" style={{ width: `${state.p * 100}%` }} />
            </div>
          </div>
        )}
        {state.phase === "error" && <p className="mt-4 rounded-lg bg-red-500/10 p-2 text-xs text-red-300">ส่งออกไม่สำเร็จ: {state.error}</p>}
        {out && (
          <div className="mt-4 rounded-xl border border-ed-line p-2">
            <video src={out.url} controls className="mx-auto max-h-64 rounded-lg" />
            <p className="mt-2 text-center text-xs text-ed-muted">
              {(out.r.blob.size / 1024 / 1024).toFixed(1)} MB · {out.r.ext.toUpperCase()}
            </p>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          {state.phase === "running" ? (
            <button type="button" onClick={() => acRef.current?.abort()} className="rounded-xl border border-ed-line px-4 py-2 text-sm hover:bg-white/10">
              ยกเลิก
            </button>
          ) : out ? (
            <a href={out.url} download={filename} className="flex items-center gap-2 rounded-xl bg-ed-accent px-4 py-2 text-sm font-semibold text-black hover:brightness-110">
              <Download size={15} /> ดาวน์โหลด
            </a>
          ) : null}
          {state.phase !== "running" && (
            <button
              type="button"
              onClick={start}
              disabled={dur <= 0}
              className={cx(
                "flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-40",
                out ? "border border-ed-line hover:bg-white/10" : "bg-ed-accent text-black hover:brightness-110",
              )}
            >
              {out ? "ส่งออกอีกครั้ง" : "เริ่มส่งออก"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
      <span className="w-24 shrink-0 text-xs text-ed-muted">{label}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Pill({ on, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { on: boolean }) {
  return (
    <button
      type="button"
      className={cx("rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-40", on ? "border-ed-accent bg-ed-accent/15 text-ed-accent" : "border-ed-line hover:bg-white/10")}
      {...rest}
    >
      {children}
    </button>
  );
}
