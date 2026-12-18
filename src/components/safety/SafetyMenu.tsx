"use client";

/**
 * "รายงาน" and "บล็อก" on a person, a job, a service or a chat. One menu for every page, so the
 * words and the order are the same everywhere; the phone apps offer the same two lines.
 */
import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ban, Ellipsis, Flag } from "lucide-react";
import { signInHref } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import { cn } from "@/lib/util/format";
import { Dropdown, menuRow } from "@/components/shell/Dropdown";
import { BlockDialog } from "./BlockDialog";
import { ReportDialog, type Reportable } from "./ReportDialog";

/** someone who can be blocked: the id of their creator profile or of their account */
export interface Person {
  id: string;
  name: string;
}

export function SafetyMenu({
  report,
  reportLabel,
  person,
  onBlocked,
  className,
}: {
  report: Reportable;
  /** the line of the menu, "รายงานบริการนี้" */
  reportLabel: string;
  /** leave out where there is nobody to block (a sample profile) */
  person?: Person;
  /** the window was closed after a block: this page is no longer theirs to see */
  onBlocked?: () => void;
  className?: string;
}) {
  const user = useSession((s) => s.user);
  const path = usePathname();
  const [open, setOpen] = useState<"report" | "block" | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // the line that was pressed goes away with the menu: the window gives focus back to the menu's button
  const show = (which: "report" | "block", close: () => void) => {
    box.current?.querySelector("button")?.focus();
    close();
    setOpen(which);
  };

  const line = (icon: ReactNode, text: string, go: () => void) =>
    user ? (
      <button type="button" onClick={go} className={menuRow}>
        {icon}
        <span className="min-w-0 truncate">{text}</span>
      </button>
    ) : (
      <Link href={signInHref(path)} className={menuRow}>
        {icon}
        <span className="min-w-0 truncate">{text}</span>
      </Link>
    );

  return (
    <div ref={box} className={cn("shrink-0 print:hidden", className)}>
      <Dropdown
        inline
        label="ตัวเลือกเพิ่มเติม"
        button={<Ellipsis size={20} aria-hidden />}
        buttonClassName="grid size-11 place-items-center rounded-full text-n-700 transition-colors hover:bg-n-100 hover:text-ink aria-expanded:bg-n-100"
        className="!p-1.5"
      >
        {(close) => (
          <>
            {line(<Flag size={18} aria-hidden className="shrink-0" />, reportLabel, () => show("report", close))}
            {person &&
              line(<Ban size={18} aria-hidden className="shrink-0" />, `บล็อก ${person.name}`, () => show("block", close))}
          </>
        )}
      </Dropdown>
      {open === "report" && <ReportDialog what={report} person={person} onClose={() => setOpen(null)} onBlocked={onBlocked} />}
      {open === "block" && person && <BlockDialog person={person} onClose={() => setOpen(null)} onBlocked={onBlocked} />}
    </div>
  );
}

/** one thing in a list that can be reported: a message, a review */
export function ReportButton({ what, person, label, onBlocked, className }: { what: Reportable; person?: Person; label: string; onBlocked?: () => void; className?: string }) {
  const user = useSession((s) => s.user);
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const look = cn("grid size-9 shrink-0 place-items-center rounded-full text-n-500 transition-colors hover:bg-n-100 hover:text-ink pointer-coarse:size-11 print:hidden", className);
  if (!user)
    return (
      <Link href={signInHref(path)} aria-label={label} title={label} className={look}>
        <Flag size={15} aria-hidden />
      </Link>
    );
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={label} title={label} className={look}>
        <Flag size={15} aria-hidden />
      </button>
      {open && <ReportDialog what={what} person={person} onClose={() => setOpen(false)} onBlocked={onBlocked} />}
    </>
  );
}
