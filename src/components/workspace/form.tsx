"use client";

/**
 * Form controls shared by Creator Hub and the employer pages. One look for every field
 * (grey fill in a card, white on the ground, 16px corners), labels above, help under the label, errors under the field.
 */
import { useEffect, useId, useRef, useState, type FocusEventHandler, type KeyboardEvent, type ReactNode } from "react";
import { ImagePlus, Minus, Plus, X } from "lucide-react";
import { cn } from "@/lib/util/format";
import { uploadPicture } from "@/lib/api/media";
import { press } from "@/components/ui/Button";
import { IconTile } from "@/components/ui/Card";
import type { DuoName } from "@/components/ui/Duo";
import { chipClass } from "@/components/ui/Pick";
import { Spinner } from "@/components/ui/Spinner";

const control =
  "w-full rounded-xl bg-raise px-4 text-base text-ink shadow-[inset_0_0_0_1px_var(--line)] outline-none transition-[background-color,box-shadow] placeholder:text-muted hover:bg-raise-hover focus:bg-white focus:shadow-[inset_0_0_0_2px_var(--ink)] aria-invalid:shadow-[inset_0_0_0_2px_var(--bad)] disabled:text-ink-2 disabled:opacity-60";
export const inputClass = `${control} h-12`;
export const areaClass = `${control} py-3 leading-relaxed`;

/**
 * A label, one line of help and the control. The error sits under the control and is tied to it with
 * `errorId` (`useChecks` gives both). `group` is for a control made of several parts, such as a Stepper.
 */
export function Field({
  label,
  hint,
  error,
  errorId,
  note,
  optional,
  count,
  group,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  errorId?: string;
  /** said in the same place while nothing is wrong */
  note?: ReactNode;
  optional?: boolean;
  /** "12/80" style counter, shown at the right of the label */
  count?: string;
  group?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const Wrap = group ? "div" : "label";
  return (
    <div className={className} data-invalid={error ? "" : undefined}>
      <Wrap className="block">
        <span className="flex items-baseline gap-2">
          <span className="text-sm font-medium">{label}</span>
          {optional && <span className="text-xs text-muted">ไม่บังคับ</span>}
          {count && <span className="tnum ml-auto text-xs text-muted">{count}</span>}
        </span>
        {hint && <span className="mt-0.5 block text-sm leading-snug text-ink-2">{hint}</span>}
        <span className="mt-1.5 block">{children}</span>
      </Wrap>
      {error ? (
        <p id={errorId} role="alert" className="mt-1 text-sm text-bad">
          {error}
        </p>
      ) : (
        note
      )}
    </div>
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
  "aria-describedby"?: string;
  onBlur?: FocusEventHandler<HTMLInputElement>;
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

/**
 * A small count: how many people, rounds or days. Press, type it, or use the arrow keys; the number
 * slides the way it changes. Not for money. Inside a Field, give the Field `group`.
 */
export function Stepper({ value, onChange, min = 0, max, by = 1, label, unit, dark, className }: { value: number; onChange: (v: number) => void; min?: number; max: number; by?: number; label: string; unit?: string; dark?: boolean; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  // while it is being typed the field may be empty for a moment
  const [typed, setTyped] = useState<string | null>(null);
  const keep = (v: number) => Math.min(max, Math.max(min, v));
  const go = (d: 1 | -1) => {
    const next = keep(value + d * by);
    setTyped(null);
    if (next === value) return;
    onChange(next);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      input.current?.animate([{ transform: `translateY(${d * 55}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  };
  const keys = (e: KeyboardEvent) => {
    const d = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    go(d);
  };
  const round = cn("grid size-11 shrink-0 place-items-center rounded-full disabled:pointer-events-none disabled:opacity-35", press, dark ? "bg-white/10 text-white hover:bg-white/20" : "text-ink hover:bg-ink/5");
  return (
    <span role="group" aria-label={label} className={cn("flex items-center", dark ? "gap-1" : "h-12 rounded-xl bg-raise px-0.5 shadow-[inset_0_0_0_1px_var(--line)] focus-within:bg-white focus-within:shadow-[inset_0_0_0_2px_var(--ink)]", className)}>
      <button type="button" onClick={() => go(-1)} disabled={value <= min} aria-label={`ลด${label}`} className={round}>
        <Minus size={17} aria-hidden />
      </button>
      <span className="flex min-w-0 flex-1 items-baseline justify-center gap-1 overflow-hidden">
        <input
          ref={input}
          role="spinbutton"
          aria-label={label}
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuetext={unit ? `${value} ${unit}` : undefined}
          value={typed ?? String(value)}
          onChange={(e) => {
            const text = e.target.value.replace(/[^\d]/g, "").slice(0, String(max).length);
            setTyped(text);
            if (text) onChange(keep(Number(text)));
          }}
          onBlur={() => setTyped(null)}
          onKeyDown={keys}
          inputMode="numeric"
          className={cn("tnum min-w-0 bg-transparent text-center text-base font-medium outline-none [box-shadow:none!important] [field-sizing:content]", !unit && "w-8")}
        />
        {unit && <span className={cn("text-sm", dark ? "text-white/70" : "text-ink-2")}>{unit}</span>}
      </span>
      <button type="button" onClick={() => go(1)} disabled={value >= max} aria-label={`เพิ่ม${label}`} className={round}>
        <Plus size={17} aria-hidden />
      </button>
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

/** an on/off switch at the right of its label; the whole row is the hit area. `note` stands just before the knob */
export function Switch({ checked, onChange, label, sub, disabled, lead, note, className }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode; disabled?: boolean; lead?: ReactNode; note?: ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cn("flex min-h-12 items-center gap-3.5", className)}>
      {lead}
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer py-1">
        <span className="block font-medium">{label}</span>
        {sub && <span className="mt-0.5 block text-sm text-ink-2">{sub}</span>}
      </label>
      {note}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "group relative h-7.5 w-12 shrink-0 rounded-full transition-colors before:absolute before:-inset-2 before:content-[''] disabled:opacity-50",
          checked ? "bg-ink active:bg-n-700" : "bg-n-300 active:bg-n-400",
        )}
      >
        {/* pressed, the knob gives way a little, like every other control */}
        <span className={cn("absolute left-1 top-1 size-5.5 rounded-full bg-white shadow-knob transition-[translate,scale] duration-150 motion-safe:group-active:scale-90", checked && "translate-x-4.5")} />
      </button>
    </div>
  );
}

/**
 * A switch that saves by itself: it moves at once, says "บันทึกแล้ว" for 1.5 s, and goes back with the
 * reason when the server refuses. `onSave` throws when it fails. Not in a form that has a save button.
 * `inline`: in a row with other buttons, where the words take the label's place and nothing moves.
 */
export function LiveSwitch({ checked, onSave, label, inline, ...rest }: { checked: boolean; onSave: (v: boolean) => Promise<unknown>; label: string; inline?: boolean; sub?: ReactNode; disabled?: boolean; lead?: ReactNode }) {
  // what was asked for, until the page has the server's answer
  const [asked, setAsked] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 1500);
    return () => clearTimeout(t);
  }, [saved]);
  const change = async (v: boolean) => {
    if (asked !== null) return;
    setAsked(v);
    setSaved(false);
    setError(null);
    try {
      await onSave(v);
      setSaved(true);
    } catch (e) {
      setError((e as Error).message || "บันทึกไม่สำเร็จ ลองอีกครั้ง");
    }
    setAsked(null);
  };
  return (
    <div>
      <Switch
        {...rest}
        label={inline ? <span className={cn("inline-block min-w-16", saved && "opacity-0")}>{label}</span> : label}
        checked={asked ?? checked}
        onChange={(v) => void change(v)}
        className={inline ? "relative" : undefined}
        note={
          <span role="status" className={cn("shrink-0 text-sm text-ink-2", inline && "pointer-events-none absolute left-0")}>
            {saved && <span className="pop-in inline-block">บันทึกแล้ว</span>}
          </span>
        }
      />
      {error && (
        <p role="alert" className="mt-0.5 text-sm text-bad">
          {error}
        </p>
      )}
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
              <Spinner size={20} />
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

/**
 * What happened to the last save, in words; "บันทึกแล้ว" goes away after 1.5 s. `beside` a button that
 * has the spinner and the tick, only what went wrong is seen and the rest is for screen readers.
 */
export function SaveNote({ state, error, beside }: { state: "idle" | "saving" | "saved" | "error"; error?: string | null; beside?: boolean }) {
  const words = state === "saving" ? "กำลังบันทึก…" : state === "saved" ? <Fleeting>บันทึกแล้ว</Fleeting> : state === "error" ? (error ?? "บันทึกไม่สำเร็จ ลองอีกครั้ง") : null;
  return (
    <span role="status" className={cn("text-sm empty:hidden", state === "error" ? "text-bad" : beside ? "sr-only" : "text-ink-2")}>
      {words}
    </span>
  );
}
function Fleeting({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setOn(false), 1500);
    return () => clearTimeout(t);
  }, []);
  return on ? children : null;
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
