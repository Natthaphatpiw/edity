"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function IconButton({
  label,
  active,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-ed-text/80 transition hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30",
        active && "bg-white/10 text-ed-accent",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="border-b border-ed-line px-4 py-3">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ed-muted">{title}</h3>
        {right}
      </div>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-3 text-xs">
      <span className="w-20 shrink-0 text-ed-muted">{label}</span>
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
    </label>
  );
}

export function Slider({
  value,
  min,
  max,
  step = 0.01,
  onChange,
  format,
  onStart,
  onEnd,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  onStart?: () => void;
  onEnd?: () => void;
}) {
  return (
    <>
      <input
        type="range"
        className="ed-range h-1 flex-1 cursor-pointer"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={onStart}
        onPointerUp={onEnd}
        onKeyUp={onEnd}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      <span className="w-12 text-right tabular-nums text-ed-text/80">{format ? format(value) : value.toFixed(2)}</span>
    </>
  );
}

export function NumberField({
  value,
  onChange,
  step = 0.1,
  min,
  max,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  return (
    <div className="flex items-center rounded-md bg-ed-panel-2 ring-1 ring-ed-line focus-within:ring-ed-accent/60">
      <input
        type="number"
        className="w-full bg-transparent px-2 py-1 text-xs tabular-nums outline-none"
        value={Number.isFinite(value) ? +value.toFixed(3) : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (Number.isFinite(v)) onChange(v);
        }}
      />
      {suffix && <span className="pr-2 text-[10px] text-ed-muted">{suffix}</span>}
    </div>
  );
}

export function ColorField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : "#000000";
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={hex}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
      />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-24 rounded-md bg-ed-panel-2 px-2 py-1 text-xs outline-none ring-1 ring-ed-line"
      />
    </div>
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="w-full rounded-md bg-ed-panel-2 px-2 py-1.5 text-xs outline-none ring-1 ring-ed-line focus:ring-ed-accent/60"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx("relative h-5 w-9 rounded-full transition", checked ? "bg-ed-accent" : "bg-white/15")}
    >
      <span className={cx("absolute top-0.5 h-4 w-4 rounded-full bg-white transition", checked ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "rounded-lg px-2.5 py-1.5 text-xs ring-1 transition",
        active ? "bg-ed-accent/15 text-ed-accent ring-ed-accent/50" : "bg-ed-panel-2 text-ed-text/80 ring-ed-line hover:ring-white/30",
      )}
    >
      {children}
    </button>
  );
}

export const fmtTime = (t: number, withMs = false) => {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const base = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  if (!withMs) return base;
  return `${base}.${String(Math.floor((t % 1) * 100)).padStart(2, "0")}`;
};
