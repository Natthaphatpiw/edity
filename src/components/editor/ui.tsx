"use client";

import { useRef, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

const noop = () => () => {};
const isMac = () => /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

/** the platform's command key as people see it on their keyboard: ⌘ on a Mac, Ctrl elsewhere */
export function useMod() {
  return useSyncExternalStore(noop, () => (isMac() ? "⌘" : "Ctrl"), () => "Ctrl");
}

/** "mod+shift+z" -> "⌘ Shift Z" / "Ctrl Shift Z" */
export function keyLabel(keys: string, mod: string) {
  const names: Record<string, string> = { shift: "Shift", escape: "Esc", space: "Space", delete: "Delete" };
  return keys
    .split("+")
    .map((k) => (k === "mod" ? mod : (names[k] ?? (k.length === 1 ? k.toUpperCase() : k))))
    .join(mod === "⌘" ? " " : " + ");
}

export function IconButton({
  label,
  keys,
  active,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; keys?: string; active?: boolean }) {
  const mod = useMod();
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      title={keys ? `${label} (${keyLabel(keys, mod)})` : label}
      className={cx(
        "grid h-8 min-w-10 shrink-0 place-items-center rounded-lg px-1.5 transition-colors disabled:pointer-events-none disabled:opacity-35 pointer-coarse:h-11 mouse:min-w-8",
        active ? "bg-sky-tint text-sky-ink" : "text-n-700 hover:bg-n-100 hover:text-ed-text",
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
    <section className="border-b border-ed-line px-4 py-3.5 last:border-b-0">
      <div className="mb-2.5 flex min-h-6 items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ed-text">{title}</h3>
        {right}
      </div>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-h-8 items-center gap-3 text-xs">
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
  // a held arrow key is one gesture (one undo step), like one drag
  const keying = useRef(false);
  return (
    <>
      <input
        type="range"
        className="ed-range h-6 min-w-0 flex-1 cursor-pointer pointer-coarse:h-11"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={onStart}
        onPointerUp={onEnd}
        onKeyDown={() => {
          if (keying.current) return;
          keying.current = true;
          onStart?.();
        }}
        onKeyUp={() => {
          keying.current = false;
          onEnd?.();
        }}
        onBlur={() => {
          if (!keying.current) return;
          keying.current = false;
          onEnd?.();
        }}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      <span className="w-12 shrink-0 whitespace-nowrap text-right tabular-nums text-n-700">{format ? format(value) : value.toFixed(2)}</span>
    </>
  );
}

const field = "rounded-md bg-ed-panel ring-1 ring-ed-line transition-shadow focus-within:ring-ed-accent";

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
    <div className={cx("flex items-center", field)}>
      <input
        type="number"
        className="w-full bg-transparent px-2 py-1.5 text-xs tabular-nums text-ed-text outline-none pointer-coarse:min-h-11"
        value={Number.isFinite(value) ? +value.toFixed(3) : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (Number.isFinite(v)) onChange(v);
        }}
      />
      {suffix && <span className="pr-2 text-xs text-ed-muted">{suffix}</span>}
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
        className="h-8 w-10 cursor-pointer rounded-md border border-ed-line bg-ed-panel p-0.5 pointer-coarse:h-11"
      />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cx("w-24 px-2 py-1.5 text-xs text-ed-text outline-none focus:ring-ed-accent pointer-coarse:min-h-11", field)}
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
      className={cx("w-full px-2 py-1.5 text-xs text-ed-text outline-none focus:ring-ed-accent pointer-coarse:min-h-11", field)}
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
      className={cx(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors before:absolute before:-inset-2.5 before:content-['']",
        checked ? "bg-ed-accent" : "bg-n-300",
      )}
    >
      <span className={cx("absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform", checked && "translate-x-4")} />
    </button>
  );
}

export function Chip({ active, onClick, children, disabled }: { active?: boolean; onClick?: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active === undefined ? undefined : active}
      className={cx(
        "rounded-lg px-2.5 py-1.5 text-xs ring-1 transition-colors disabled:opacity-40 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
        active ? "bg-sky-tint font-medium text-sky-ink ring-sky-deep/40" : "bg-ed-panel text-n-700 ring-ed-line hover:ring-n-400",
      )}
    >
      {children}
    </button>
  );
}

/** a row of tabs under a panel header; the current one carries the lime dot the rest of Edity uses for "you are here" */
export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="ed-scroll flex shrink-0 gap-1 overflow-x-auto border-b border-ed-line px-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cx(
              "relative shrink-0 whitespace-nowrap px-2.5 py-2.5 text-sm transition-colors pointer-coarse:min-h-11",
              on ? "font-semibold text-ed-text" : "text-ed-muted hover:text-ed-text",
            )}
          >
            {o.label}
            {on && <span aria-hidden className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-lime ring-1 ring-lime-deep" />}
          </button>
        );
      })}
    </div>
  );
}

/** a key cap, for the shortcuts sheet and menus */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-ed-line bg-ed-panel-2 px-1 font-sans text-xs font-medium text-n-700">
      {children}
    </kbd>
  );
}

/** buttons the editor shares: one ink pill for the main action of an area, a line button for the rest */
export const btn = {
  ink: "inline-flex items-center justify-center gap-1.5 rounded-full bg-ed-text px-4 text-sm font-semibold text-white transition-colors hover:bg-n-700 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
  line: "inline-flex items-center justify-center gap-1.5 rounded-full border border-ed-line bg-ed-panel px-3.5 text-sm font-medium text-ed-text transition-colors hover:border-n-400 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
  sky: "inline-flex items-center justify-center gap-1.5 rounded-full bg-sky-tint px-3.5 text-sm font-semibold text-sky-ink transition-colors hover:bg-note-sky active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
};

/** a quiet text action in a section header ("reset", "clear"); grows to a 40px target on phones */
export const textAction = "rounded text-xs underline-offset-2 hover:underline -my-2 mouse:my-0 pointer-coarse:min-h-11 px-2 mouse:px-1";

export const fmtTime = (t: number, withMs = false) => {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const base = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  if (!withMs) return base;
  return `${base}.${String(Math.floor((t % 1) * 100)).padStart(2, "0")}`;
};
