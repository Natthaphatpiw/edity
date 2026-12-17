"use client";

import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { exportProject, type ExportResult, type ExportSettings } from "@/lib/editor/export";
import { ASPECT_SIZES } from "@/lib/editor/types";
import { projectDuration } from "@/lib/editor/ops";
import { FONT_FAMILIES, ensureTextFonts, ensureVideoFonts, projectTexts } from "./fonts-client";
import { btn, cx, fmtTime } from "./ui";
import { useFocusInside } from "@/lib/util/focus";
import { SaveClip } from "@/components/clips/SaveClip";
import { countExport } from "@/lib/templates/open";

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
  const box = useRef<HTMLDivElement>(null);
  useFocusInside(box, open);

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

  // Esc closes the dialog, except mid-render: stopping a render is a button the user presses on purpose
  const running = state.phase === "running";
  useEffect(() => {
    if (!open || running) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      setState({ phase: "idle", p: 0, label: "" });
      setOut(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, running, setOpen]);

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
      await ensureTextFonts(projectTexts(project));
      const r = await exportProject(project, { width: W, height: H, fps, quality }, FONT_FAMILIES, (p, label) => setState({ phase: "running", p, label }), ac.signal);
      setOut({ url: URL.createObjectURL(r.blob), r });
      setState({ phase: "done", p: 1, label: "เสร็จแล้ว" });
      countExport(project);
    } catch (e) {
      const err = e as Error;
      setState({ phase: err.name === "AbortError" ? "idle" : "error", p: 0, label: "", error: err.message });
    }
  };

  const filename = `${project.name || "edity"}-${project.aspectRatio.replace(":", "x")}-${res}p.${out?.r.ext ?? "mp4"}`;

  return (
    <div ref={box} className="fixed inset-0 z-50 grid place-items-center bg-n-900/40 p-4" role="dialog" aria-modal aria-label="ส่งออกวิดีโอ">
      <div className="ed-scroll max-h-[90dvh] w-full max-w-md overflow-y-auto pop p-5 text-ed-text sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">ส่งออกวิดีโอ</h2>
          <button type="button" aria-label="ปิด" onClick={close} className="grid h-8 w-10 place-items-center rounded-lg text-n-700 hover:bg-n-100 hover:text-ed-text pointer-coarse:h-11 mouse:w-8">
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
            {W}×{H} ({project.aspectRatio}) ยาว {fmtTime(dur)} เรนเดอร์ในเบราว์เซอร์ของคุณ ไม่อัปโหลดไฟล์
          </p>
        </div>

        {state.phase === "running" && (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs text-ed-muted">
              <span>{state.label}</span>
              <span>{Math.round(state.p * 100)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-n-100" role="progressbar" aria-label={state.label || "ส่งออกวิดีโอ"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.p * 100)}>
              <div className="h-full w-full origin-left bg-ed-accent transition-transform" style={{ transform: `scaleX(${state.p})` }} />
            </div>
          </div>
        )}
        {state.phase === "error" && <p role="alert" className="mt-4 rounded-lg bg-bad-tint p-2.5 text-xs text-bad">ส่งออกไม่สำเร็จ: {state.error}</p>}
        {out && (
          <div className="mt-4 rounded-2xl bg-n-100 p-2">
            <video src={out.url} controls className="mx-auto max-h-64 rounded-lg bg-n-900" />
            <p className="mt-2 text-center text-xs text-ed-muted">
              {(out.r.blob.size / 1024 / 1024).toFixed(1)} MB {out.r.ext.toUpperCase()}
            </p>
          </div>
        )}

        {out && (
          <div className="mt-3 flex justify-center">
            <SaveClip key={out.url} size="sm" blob={out.r.blob} name={filename} title={project.name || "คลิปจาก Edity"} project={() => useEditor.getState().project} />
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          {state.phase === "running" ? (
            <button type="button" onClick={() => acRef.current?.abort()} className={cx(btn.line, "h-10")}>
              ยกเลิก
            </button>
          ) : out ? (
            <a href={out.url} download={filename} className={cx(btn.ink, "h-10")}>
              <Download size={15} /> ดาวน์โหลด
            </a>
          ) : null}
          {state.phase !== "running" && (
            <button
              type="button"
              onClick={start}
              disabled={dur <= 0}
              className={cx(out ? btn.line : btn.ink, "h-10")}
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
      aria-pressed={on}
      className={cx("min-h-9 rounded-full border px-3.5 py-1 text-xs transition-colors disabled:opacity-40 pointer-coarse:min-h-11", on ? "border-transparent bg-ed-text font-medium text-white" : "border-transparent bg-n-100 text-n-700 hover:bg-n-200")}
      {...rest}
    >
      {children}
    </button>
  );
}
