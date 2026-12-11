"use client";

/**
 * Form controls shared by Creator Hub and the employer pages. One look for every field
 * (12px corners, hairline, sky focus), labels above, help under the label, errors under the field.
 */
import { useId, useRef, useState, type ReactNode } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { cn } from "@/lib/util/format";
import { uploadPicture } from "@/lib/api/media";

export const inputClass =
  "h-11 w-full rounded-[12px] border border-line bg-white px-3.5 text-[15px] text-ink outline-none transition-colors placeholder:text-muted focus:border-sky-deep disabled:bg-n-50 disabled:text-ink-2";
export const areaClass =
  "w-full rounded-[12px] border border-line bg-white px-3.5 py-2.5 text-[15px] leading-relaxed text-ink outline-none transition-colors placeholder:text-muted focus:border-sky-deep";

export function Field({
  label,
  hint,
  error,
  optional,
  count,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  /** "12/80" style counter, shown at the right of the label */
  count?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)} data-invalid={error ? "" : undefined}>
      <span className="flex items-baseline gap-2">
        <span className="text-[14px] font-semibold">{label}</span>
        {optional && <span className="text-[12.5px] text-muted">ไม่บังคับ</span>}
        {count && <span className="tnum ml-auto text-[12.5px] text-muted">{count}</span>}
      </span>
      {hint && <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
      {error && (
        <span role="alert" className="mt-1 block text-[13px] text-bad">
          {error}
        </span>
      )}
    </label>
  );
}

/** after a save that validation stopped: put the keyboard on the first field that shows an error */
export function focusFirstInvalid(root: HTMLElement | null) {
  // a timeout, not an animation frame: the errors are on the page by then, and it also runs in a background tab
  setTimeout(() => root?.querySelector<HTMLElement>("[data-invalid] input, [data-invalid] textarea, [data-invalid] select")?.focus(), 0);
}

/** a group of fields with its own heading; groups are separated by space and a hairline, not boxes */
export function Group({ title, sub, children, id }: { title: string; sub?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-28 border-t border-line-2 py-8 first:border-t-0 first:pt-2">
      <h2 className="text-[1.15rem] font-bold leading-tight">{title}</h2>
      {sub && <p className="mt-1 max-w-[62ch] text-[14px] text-ink-2">{sub}</p>}
      <div className="mt-5 grid gap-5">{children}</div>
    </section>
  );
}

/** digits only; the value stays a string so an empty field is possible */
export function NumberInput({
  value,
  onChange,
  suffix,
  placeholder,
  className,
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
}) {
  return (
    <span className={cn("relative block", className)}>
      <input
        value={value ? Number(value).toLocaleString("en-US") : ""}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "").slice(0, 10))}
        inputMode="numeric"
        placeholder={placeholder}
        className={cn(inputClass, "tnum", suffix && "pr-14")}
        {...rest}
      />
      {suffix && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[14px] text-ink-2">{suffix}</span>}
    </span>
  );
}

/** pick several (or one) from a short list; `max` stops further picks and says so */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  max,
  single,
  label,
  render,
}: {
  options: readonly (readonly [T, string])[];
  value: T[];
  onChange: (v: T[]) => void;
  max?: number;
  single?: boolean;
  /** accessible name of the group */
  label: string;
  render?: (key: T, text: string) => ReactNode;
}) {
  const full = !single && !!max && value.length >= max;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(([k, text]) => {
        const on = value.includes(k);
        return (
          <button
            key={k}
            type="button"
            aria-pressed={on}
            disabled={!on && full}
            onClick={() => onChange(single ? [k] : on ? value.filter((x) => x !== k) : [...value, k])}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[14px] transition-colors disabled:opacity-40 sm:min-h-9",
              on ? "border-ink bg-ink font-medium text-white" : "border-line bg-white text-ink-2 hover:border-n-400 hover:text-ink",
            )}
          >
            {render ? render(k, text) : text}
          </button>
        );
      })}
    </div>
  );
}

/** an on/off switch with its label; the whole row is the hit area */
export function Switch({ checked, onChange, label, sub, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; sub?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-50",
          checked ? "border-ink bg-ink" : "border-n-300 bg-n-200",
        )}
      >
        <span className={cn("absolute top-1/2 h-[18px] w-[18px] -translate-y-1/2 rounded-full bg-white shadow-object transition-[left] duration-150", checked ? "left-[22px]" : "left-[2px]")} />
      </button>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-[15px] font-medium">{label}</span>
        {sub && <span className="mt-0.5 block text-[13.5px] leading-snug text-ink-2">{sub}</span>}
      </label>
    </div>
  );
}

/**
 * Picks a picture, uploads it, and hands back the URL to save. `shape` only changes the preview.
 * The preview shows the local file at once, so a slow upload never looks stuck.
 */
export function PicturePicker({
  value,
  onChange,
  userId,
  shape = "wide",
  label,
  className,
}: {
  value: string;
  onChange: (url: string) => void;
  userId: string;
  shape?: "round" | "wide" | "tall";
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [local, setLocal] = useState<string | null>(null);
  const shown = local ?? value;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    setBusy(true);
    const preview = URL.createObjectURL(file);
    setLocal(preview);
    try {
      onChange(await uploadPicture(file, userId, shape === "round" ? 640 : 1600));
    } catch (e) {
      setErr((e as Error).message);
      setLocal(null);
      URL.revokeObjectURL(preview);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };

  const box = shape === "round" ? "h-24 w-24 rounded-full" : shape === "tall" ? "aspect-[9/16] w-28 rounded-[12px]" : "aspect-[4/3] w-44 rounded-[12px]";
  return (
    <div className={className}>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => ref.current?.click()}
          tabIndex={-1}
          aria-hidden
          className={cn("group relative grid shrink-0 place-items-center overflow-hidden border border-dashed border-n-300 bg-n-50 text-ink-2 transition-colors hover:border-n-500 hover:text-ink", box, shown && "border-solid border-line")}
        >
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element -- a picture the user just chose (object URL) or uploaded
            <img src={shown} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          ) : (
            <ImagePlus size={22} strokeWidth={1.6} />
          )}
          {busy && (
            <span className="absolute inset-0 grid place-items-center bg-white/70">
              <Loader2 size={20} className="animate-spin" />
            </span>
          )}
        </button>
        <div className="min-w-0 text-[13.5px] text-ink-2">
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" onClick={() => ref.current?.click()} className="inline-flex min-h-10 items-center font-semibold text-ink underline underline-offset-4 hover:text-sky-deep">
              {shown ? "เปลี่ยนรูป" : label}
            </button>
            {shown && !busy && (
              <button
                type="button"
                onClick={() => {
                  setLocal(null);
                  onChange("");
                }}
                className="inline-flex min-h-10 items-center gap-1 text-ink-2 hover:text-bad"
              >
                <X size={14} /> เอาออก
              </button>
            )}
          </div>
          <p>JPG PNG หรือ WebP ระบบย่อให้เองก่อนอัปโหลด</p>
          {err && (
            <p role="alert" className="mt-1 text-bad">
              {err}
            </p>
          )}
        </div>
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void pick(e.target.files?.[0])} />
    </div>
  );
}

/** what happened to the last save, said in words next to the save button */
export function SaveNote({ state, error }: { state: "idle" | "saving" | "saved" | "error"; error?: string | null }) {
  if (state === "idle") return null;
  return (
    <span role="status" className={cn("text-[14px]", state === "error" ? "text-bad" : "text-ink-2")}>
      {state === "saving" ? "กำลังบันทึก…" : state === "saved" ? "บันทึกแล้ว" : (error ?? "บันทึกไม่สำเร็จ ลองอีกครั้ง")}
    </span>
  );
}

/** a quiet panel for the empty state of a list: what belongs here and the one way to start */
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[16px] border border-dashed border-n-300 px-5 py-8 text-center">
      <p className="text-[15px] font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-[46ch] text-[14px] text-ink-2">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
