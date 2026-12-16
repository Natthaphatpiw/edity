"use client";

/**
 * The picture studio in a window over the composer, so creators can generate, refine, download,
 * and 1-click attach AI images straight into their clip without leaving the page.
 */
import { Modal } from "@/components/workspace/Modal";
import { AIImageStudio, IMAGE_STUDIO_SUB, IMAGE_STUDIO_TITLE } from "./AIImageStudio";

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
  if (!open) return null;
  return (
    <Modal title={IMAGE_STUDIO_TITLE} sub={IMAGE_STUDIO_SUB} onClose={onClose} className="!max-w-[1040px]">
      <AIImageStudio mode="modal" remainingSlots={remainingSlots} onAttachToClip={onAttachToClip} />
    </Modal>
  );
}
