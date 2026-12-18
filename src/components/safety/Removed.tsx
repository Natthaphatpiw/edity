import { REMOVED_NOTES, type RemovableTarget } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Tag } from "@/components/ui/Card";

/** beside something the Edity team took down, which only its owner still gets */
export function Removed({ what, className }: { what: RemovableTarget; className?: string }) {
  return <p className={cn("rounded-2xl bg-bad-tint px-4 py-2.5 text-sm text-bad", className)}>{REMOVED_NOTES[what]}</p>;
}

/** the same in a word, where a line does not fit */
export const RemovedTag = ({ className }: { className?: string }) => (
  <Tag tone="bad" className={className}>
    ทีม Edity นำออกแล้ว
  </Tag>
);
