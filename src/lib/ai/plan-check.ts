/**
 * The parts of the reviewer's checklist a machine can test, run on the planner's draft.
 *
 * The review stage reads the whole draft and writes the whole plan again: about a fifth of a
 * run's cost and its slowest wait after planning. On the eval's plans it changed nothing these
 * checks (or any other measured check) could see. So when the server says `review: "auto"`,
 * the pipeline runs this first and calls the reviewer only when a check fails, handing it the
 * findings to fix. With `review: "always"` (the default) nothing changes.
 *
 * Pure: no project, no DOM. The eval runs it on every plan to count how often review is needed.
 */
import type { CreativeBrief, EditScript, PlanOp, UserPreferences, VideoUnderstanding } from "./contracts";

export interface PlanCheck {
  /** what a reviewer has to fix (Thai, written for the review model) */
  findings: string[];
  /** what the creator should know: the reviewer's `warnings`, when no reviewer runs */
  warnings: string[];
}

const span = (o: PlanOp) => ({ start: o.start, end: Math.max(o.end ?? o.start + 2, o.start + 0.3) });
const f1 = (n: number) => n.toFixed(1);

export function checkPlan(
  script: EditScript,
  o: {
    understanding: VideoUnderstanding | null;
    preferences?: UserPreferences | null;
    brief?: CreativeBrief | null;
    /** what the validator could not run in this draft (its warnings are things it already put right) */
    errors?: string[];
    /** the user's own pictures: every one must be placed once, or skipped with a reason */
    pictureIds?: string[];
  },
): PlanCheck {
  const findings: string[] = [...(o.errors ?? [])];
  const warnings: string[] = [];
  const segs = (script.segments ?? []).filter((g) => g.to > g.from);
  const ops = script.ops ?? [];
  const kept = (assetId: string, t: number) => segs.some((g) => g.assetId === assetId && t >= g.from - 0.05 && t <= g.to + 0.05);
  const keptSeconds = segs.reduce((s, g) => s + (g.to - g.from) / (g.speed || 1), 0);
  if (keptSeconds < 2) findings.push(`คลิปที่เหลือยาวแค่ ${f1(keptSeconds)} วินาที`);

  // 3. cuts: never inside a spoken line, never through a pause the understanding said to keep
  for (const u of o.understanding ?? []) {
    const mine = segs.filter((g) => g.assetId === u.assetId);
    const edges = mine.flatMap((g, i) => {
      const prev = mine[i - 1],
        next = mine[i + 1];
      return [
        ...(g.from > 0.05 && !(prev && Math.abs(prev.to - g.from) < 0.02) ? [g.from] : []),
        ...(g.to < u.duration - 0.05 && !(next && Math.abs(next.from - g.to) < 0.02) ? [g.to] : []),
      ];
    });
    for (const t of edges) {
      const line = (u.transcript ?? []).find((l) => t > l.start + 0.2 && t < l.end - 0.2);
      if (line) findings.push(`รอยตัดที่ ${f1(t)}s อยู่กลางประโยค "${line.text.slice(0, 30)}" (${f1(line.start)}–${f1(line.end)}s)`);
    }
    for (const s of u.silenceReview ?? []) {
      if (s.verdict !== "keep" || s.end - s.start < 0.4) continue;
      const mid = (s.start + s.end) / 2;
      // only a pause between two kept stretches counts: one before the first kept second was cut on purpose
      if (!kept(u.assetId, mid) && mine.some((g) => g.to <= s.start + 0.3) && mine.some((g) => g.from >= s.end - 0.3)) findings.push(`ช่วง ${f1(s.start)}–${f1(s.end)}s ควรเก็บไว้ (${s.reason.slice(0, 40)}) แต่ถูกตัดออก`);
    }
    // risky claims that stay in the clip: the creator is told, reviewer or not
    for (const c of [...(u.claims ?? [])].sort((a, b) => Number(b.risk === "high") - Number(a.risk === "high")))
      if (c.risk !== "low" && kept(u.assetId, (c.start + c.end) / 2)) warnings.push(`คำพูดที่อาจเป็นคำเคลมเสี่ยง: "${c.text.slice(0, 60)}"${c.note ? ` (${c.note.slice(0, 80)})` : ""}`);
  }

  // 1. what the user confirmed
  const p = o.preferences;
  const captions = ops.filter((x) => x.tool === "captions");
  const mode = p?.captionMode ?? (o.brief?.captions.enabled ? o.brief.captions.mode : undefined);
  if (mode === "none" && captions.length) findings.push("ผู้ใช้ไม่ต้องการซับ แต่แผนมี op captions");
  if ((mode === "full-punchy" || mode === "full-clean") && !captions.length) findings.push(`ผู้ใช้เลือกซับแบบ ${mode} แต่แผนไม่มี op captions`);
  if (mode === "selective-focus" && captions.some((c) => !c.captionLines?.length)) findings.push("ผู้ใช้เลือกซับเฉพาะจุด (selective-focus) แต่แผนใส่ซับทั้งคลิป");
  if (p?.musicMode === "none" && ops.some((x) => x.tool === "music")) findings.push("ผู้ใช้ไม่ต้องการเพลง แต่แผนมี op music");
  if (p && (p.sfxStyle === "none" || p.sfxIntensityPct <= 0) && ops.some((x) => x.tool === "sfx")) findings.push("ผู้ใช้ไม่ต้องการเสียงเอฟเฟกต์ แต่แผนมี op sfx");
  if (p?.illustrations && !p.illustrations.use && ops.some((x) => x.tool === "image" && !x.pictureId)) findings.push("ผู้ใช้ไม่ได้เลือกภาพประกอบ แต่แผนมี op image ที่ค้นหรือวาดภาพ");

  // 5. every product has its header
  const texts = ops.filter((x) => x.tool === "text" && x.text);
  const products = (o.understanding ?? []).flatMap((u) => u.products ?? []);
  if (products.length && !texts.some((t) => t.preset === "product-header" || t.preset === "product-luxury")) findings.push(`คลิปมีสินค้า ${products.length} ชิ้น แต่ไม่มีหัวข้อสินค้า (product-header / product-luxury)`);

  // 7. disclosure
  if (o.brief?.compliance.disclosure && !texts.some((t) => /โฆษณา|สนับสนุน|sponsored|#ad\b/i.test(t.text!))) findings.push("บรีฟให้เปิดเผยโฆษณา แต่ไม่มีข้อความ #โฆษณา / ได้รับการสนับสนุน");

  // 6. three or more texts planned for the same spot at the same time (the compiler separates two)
  for (let i = 0; i < texts.length; i++) {
    const a = texts[i];
    const same = texts.filter((b, j) => j !== i && b.timeRef === a.timeRef && (b.position ?? "top") === (a.position ?? "top") && span(b).start < span(a).end - 0.3 && span(b).end > span(a).start + 0.3);
    if (same.length >= 2) {
      findings.push(`ข้อความ ${same.length + 1} ชิ้นซ้อนกันที่ตำแหน่ง ${a.position ?? "top"} ช่วง ${f1(a.start)}s`);
      break;
    }
  }

  // the user's own pictures
  if (o.pictureIds?.length) {
    const own = ops.filter((x) => x.tool === "image" && x.pictureId);
    const placed = new Set(own.map((x) => x.pictureId!));
    const skipped = new Set((script.skippedPictures ?? []).filter((s) => s.reason?.trim()).map((s) => s.pictureId));
    const forgotten = o.pictureIds.filter((id) => !placed.has(id) && !skipped.has(id));
    if (forgotten.length) findings.push(`รูปของผู้ใช้ยังไม่ได้วางและไม่ได้บอกเหตุผล: ${forgotten.join(", ")}`);
    if (own.some((x) => !o.pictureIds!.includes(x.pictureId!))) findings.push("มี op image ที่อ้าง pictureId ซึ่งไม่อยู่ใน userPictures");
    if (own.length > placed.size) findings.push("รูปของผู้ใช้บางรูปถูกวางมากกว่าหนึ่งครั้ง");
    for (let i = 0; i < own.length; i++)
      for (let j = i + 1; j < own.length; j++)
        if (own[i].timeRef === own[j].timeRef && span(own[i]).start < span(own[j]).end && span(own[j]).start < span(own[i]).end) findings.push(`รูปของผู้ใช้สองรูปซ้อนเวลากันช่วง ${f1(Math.max(own[i].start, own[j].start))}s`);
    for (const x of own) if (x.timeRef === "source" && !kept(x.assetId, x.start)) findings.push(`รูป ${x.pictureId} วางที่ ${f1(x.start)}s ซึ่งถูกตัดออกจากคลิป`);
  }

  return { findings: [...new Set(findings)], warnings: [...new Set(warnings)].slice(0, 4) };
}
