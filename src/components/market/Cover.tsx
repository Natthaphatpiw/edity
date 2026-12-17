import { cn, initialOf } from "@/lib/util/format";
import { Initial } from "@/components/shell/AccountButton";
import { Duo } from "@/components/ui/Duo";

/** soft tints behind a first letter, so people in one list can be told apart before they have a picture */
const TINTS = ["#cfe3f8", "#dfd9f5", "#f6e3c8", "#d9ecdf", "#f6d9e1"];

/** a creator or a brand: their picture, or the first letter of the name on a tint that stays theirs */
export function Face({ name, image, size = 52, className }: { name: string; image?: string | null; size?: number; className?: string }) {
  if (image) return <Initial name={name} image={image} size={size} />;
  const letters = Array.from(name.trim());
  const tint = TINTS[letters.reduce((a, ch) => a + (ch.codePointAt(0) ?? 0), 0) % TINTS.length];
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full font-medium text-ink", className)} style={{ width: size, height: size, fontSize: size * 0.4, background: tint }}>
      {initialOf(name)}
    </span>
  );
}

/** Edity checked who this is */
export function Verified({ size = 16 }: { size?: number }) {
  return (
    <>
      <Duo name="shield" size={size} />
      <span className="sr-only">ยืนยันตัวตนแล้ว</span>
    </>
  );
}

/** a list that draws its own card on the ground, and stays plain rows where a card already holds it */
export const listCard = "card !py-1.5 divide-y divide-line-2 [.card_&]:rounded-none [.card_&]:border-0 [.card_&]:bg-none [.card_&]:!p-0 [.card_&]:shadow-none";

/** a row of such a list whose link covers all of it. The tint sits behind the row, so the hairlines stay straight */
export const listRow =
  "relative isolate before:absolute before:-inset-x-2.5 before:inset-y-1 before:-z-10 before:rounded-2xl before:transition-colors before:content-[''] hover:before:bg-n-100";
