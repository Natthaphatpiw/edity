"use client";

/**
 * Modal overlay wrapper around AIImageStudio so creators can generate, refine, download,
 * and 1-click attach AI images straight into their Studio composer without leaving the page.
 */
import { useEffect } from "react";
import { AIImageStudio } from "./AIImageStudio";

export function AIImageStudioModal({
  open,
  remainingSlots,
  onAttachToClip,
  onClose,
}: {
  open: boolean;
  remainingSlots: number;
  onAttachToClip: (file: File, suggestedPrompt?: string) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="สร้างภาพด้วย AI"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-object">
        <AIImageStudio mode="modal" remainingSlots={remainingSlots} onAttachToClip={onAttachToClip} onClose={onClose} />
      </div>
    </div>
  );
}
