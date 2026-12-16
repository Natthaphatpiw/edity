"use client";

/**
 * Form controls shared by Creator Hub and the employer pages. One look for every field
 * (grey fill in a card, white on the ground, 16px corners), labels above, help under the label, errors under the field.
 */
import { useId, useRef, useState, type ReactNode } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { cn } from "@/lib/util/format";
import { uploadPicture } from "@/lib/api/media";
import { IconTile } from "@/components/ui/Card";
import type { DuoName } from "@/components/ui/Duo";
import { chipClass } from "@/components/ui/Pick";

const control =
  "w-full rounded-xl bg-raise px-4 text-base text-ink shadow-[inset_0_0_0_1px_var(--line)] outline-none transition-[background-color,box-shadow] placeholder:text-muted hover:bg-raise-hover focus:bg-white focus:shadow-[inset_0_0_0_2px_var(--ink)] aria-invalid:shadow-[inset_0_0_0_2px_var(--bad)] disabled:text-ink-2 disabled:opacity-60";
export const inputClass = `${control} h-12`;
export const areaClass = `${control} py-3 leading-relaxed`;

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
        <span className="text-sm font-medium">{label}</span>
        {optional && <span className="text-xs text-muted">ไม่บังคับ</span>}
        {count && <span className="tnum ml-auto text-xs text-muted">{count}</span>}
      </span>
      {hint && <span className="mt-0.5 block text-sm leading-snug text-ink-2">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
      {error && (
        <span role="alert" className="mt-1 block text-sm text-bad">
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

/** a group of fields with its own heading, on a card of its own. Do not put it inside another card */
export function Group({ title, sub, children, id }: { title: string; sub?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="card mt-5 scroll-mt-28 first:mt-0">
      <h2 className="text-xl font-semibold">{title}</h2>
      {sub && <p className="mt-0.5 max-w-[62ch] text-sm text-ink-2">{sub}</p>}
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
      {suffix && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-ink-2">{suffix}</span>}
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
            className={chipClass(on)}
          >
            {render ? render(k, text) : text}
          </button>
        );
      })}
    </div>
  );
}

/** an on/off switch at the right of its label; the whole row is the hit area */
export function Switch({ checked, onChange, label, sub, disabled, lead }: { checked: boolean; onChange: (v: boolean) => void; label: string; sub?: ReactNode; disabled?: boolean; lead?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex min-h-12 items-center gap-3.5">
      {lead}
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer py-1">
        <span className="block font-medium">{label}</span>
        {sub && <span className="mt-0.5 block text-sm text-ink-2">{sub}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-7.5 w-12 shrink-0 rounded-full transition-colors before:absolute before:-inset-2 before:content-[''] disabled:opacity-50",
          checked ? "bg-ink" : "bg-n-300",
        )}
      >
        <span className={cn("absolute left-1 top-1 size-5.5 rounded-full bg-white shadow-knob transition-transform duration-150", checked && "translate-x-4.5")} />
      </button>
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

  const box = shape === "round" ? "h-24 w-24 rounded-full" : shape === "tall" ? "aspect-[9/16] w-28 rounded-2xl" : "aspect-[4/3] w-44 rounded-2xl";
  return (
    <div className={className}>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => ref.current?.click()}
          tabIndex={-1}
          aria-hidden
          className={cn("group relative grid shrink-0 place-items-center overflow-hidden border-[1.5px] border-dashed border-[#b4c0cf] bg-n-50 text-ink-2 transition-colors hover:border-ink hover:text-ink", box, shown && "border-0")}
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
        <div className="min-w-0 text-sm text-ink-2">
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" onClick={() => ref.current?.click()} className="inline-flex min-h-11 items-center font-medium text-sky-deep hover:text-ink hover:underline">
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
    <span role="status" className={cn("text-sm", state === "error" ? "text-bad" : "text-ink-2")}>
      {state === "saving" ? "กำลังบันทึก…" : state === "saved" ? "บันทึกแล้ว" : (error ?? "บันทึกไม่สำเร็จ ลองอีกครั้ง")}
    </span>
  );
}

/** the empty state of a list: what belongs here and the one way to start. It is a card; on a card use `plain` */
export function Empty({ title, children, action, plain, icon }: { title: string; children?: ReactNode; action?: ReactNode; plain?: boolean; icon?: DuoName }) {
  return (
    <div className={cn("flex flex-col items-center px-4 py-10 text-center", !plain && "card")}>
      {icon && <IconTile name={icon} size={56} className="mb-4" />}
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-[46ch] text-sm text-ink-2">{children}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

const CHEVRON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M5 8l5 5 5-5' fill='none' stroke='%2316191d' stroke-width='1.8' stroke-linecap='round'/%3E%3C/svg%3E\")";

/** a native select in the house look; `label` names it when there is no visible label around it */
export function Dropdown<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, string])[];
  label?: string;
  className?: string;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value as T)}
      className={cn(inputClass, "min-w-0 appearance-none truncate bg-[length:14px] bg-[right_14px_center] bg-no-repeat !pr-10", className)}
      style={{ backgroundImage: CHEVRON }}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
