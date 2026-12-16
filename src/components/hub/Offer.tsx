import type { ReactNode } from "react";

/**
 * Help from Edity offered inside a form: what it can do, one button, and the answer under it.
 * It sits on a card, so it is a sky fill, not a card of its own. Its buttons are white.
 */
export function Offer({ text, action, children }: { text: ReactNode; action: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-note-sky p-4 [&_button]:!bg-white [&_button]:hover:!bg-n-50">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <p className="min-w-0 flex-1 basis-[240px] text-[0.9375rem]">{text}</p>
        {action}
      </div>
      {children}
    </div>
  );
}
