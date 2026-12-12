/**
 * Machine-verifiable QA checks run on the planner's draft BEFORE LLM3 review (and to gate review in auto mode).
 * Catches real failure modes directly: over-cutting, mid-sentence cuts, duplicate titles,
 * sparse text/SFX deserts, missing illustrations, emoji spam, double BGM, and missing user media.
 *
 * Pure: no project, no DOM.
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
const normKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/^\d+\s*[.)-]?\s*/, "")
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .trim();
const ALLOWED_EMOJI = new Set(["❤", "❤️", "♥", "⭐", "★", "🎄", "🎁", "🎂"]);
const EMOJI_RE = /(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/gu;

export function checkPlan(
  script: EditScript,
  o: {
    understanding: VideoUnderstanding | null;
    preferences?: UserPreferences | null;
    brief?: CreativeBrief | null;
    /** what the validator could not run in this draft */
    errors?: string[];
    /** the user's own pictures: every one must be placed once, or skipped with a reason */
    pictureIds?: string[];
    /** the user's own secondary overlay video clips */
    overlayIds?: string[];
  },
): PlanCheck {
  const findings: string[] = [...(o.errors ?? [])];
  const warnings: string[] = [];
  const segs = (script.segments ?? []).filter((g) => g.to > g.from);
  const ops = script.ops ?? [];
  const kept = (assetId: string, t: number) => segs.some((g) => g.assetId === assetId && t >= g.from - 0.05 && t <= g.to + 0.05);
  const keptSeconds = segs.reduce((s, g) => s + (g.to - g.from) / (g.speed || 1), 0);
  const origSeconds = (o.understanding ?? []).reduce((s, u) => s + (u.duration || 0), 0);
  if (keptSeconds < 2) findings.push(`คลิปที่เหลือยาวแค่ ${f1(keptSeconds)} วินาที`);

  const p = o.preferences;
  const tightness = p?.pacingTightnessPct ?? (p?.pacingStyle === "natural" ? 20 : p?.pacingStyle === "ultra-fast" ? 85 : 55);
  const targetSec = o.brief?.pacing.targetDurationSec ?? 0;

  // Map a source/timeline/end op to approximate timeline start for distribution checks
  const tlStartOf = (op: PlanOp): number | null => {
    if (op.timeRef === "timeline") return Math.max(0, Math.min(keptSeconds, op.start));
    if (op.timeRef === "end") return Math.max(0, keptSeconds - op.start);
    let cursor = 0;
    for (const g of segs) {
      const d = (g.to - g.from) / (g.speed || 1);
      if (g.assetId === op.assetId && op.start >= g.from - 0.2 && op.start <= g.to + 0.2) {
        return cursor + Math.max(0, (op.start - g.from) / (g.speed || 1));
      }
      cursor += d;
    }
    return null;
  };

  // 1. Pacing & Over-cutting protection
  if (origSeconds >= 10 && targetSec === 0) {
    if (tightness <= 10 && keptSeconds < origSeconds * 0.85) {
      findings.push(`ผู้ใช้เลือกปล่อยไหลธรรมชาติ (${tightness}%) แต่แผนตัดคลิปหายไปถึง ${Math.round((1 - keptSeconds / origSeconds) * 100)}% — ให้เก็บต่อเนื่องแทบทั้งคลิป ห้ามตัดช่วงเงียบกลางคลิป`);
    }
    const allLines = (o.understanding ?? []).flatMap((u) => (u.transcript ?? []).map((l) => ({ assetId: u.assetId, ...l })));
    if (allLines.length >= 6 && tightness < 75) {
      const keptLines = allLines.filter((l) => kept(l.assetId, (l.start + l.end) / 2)).length;
      const keepRatio = keptLines / allLines.length;
      if (keepRatio < 0.6) {
        findings.push(
          `แผนตัดประโยคพูดหายไปมากเกินไป (เหลือแค่ ${Math.round(keepRatio * 100)}% ของคำพูด) ทั้งที่ผู้ใช้ไม่ได้สั่งให้ย่อความยาว — ห้ามตัดเนื้อหาสำคัญทิ้ง ให้ตัดเฉพาะช่วงเงียบเปล่า คำเติม เอ่อ/อ่า และเทคซ้ำเท่านั้น`,
        );
      }
    }
  }

  // 2. Cuts: never inside a spoken line, never through a pause the understanding said to keep
  let midSentenceCount = 0;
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
      const line = (u.transcript ?? []).find((l) => t > l.start + 0.15 && t < l.end - 0.15);
      if (line && midSentenceCount < 4) {
        midSentenceCount++;
        findings.push(`รอยตัดที่ ${f1(t)}s อยู่กลางประโยค "${line.text.slice(0, 30)}" (${f1(line.start)}–${f1(line.end)}s)`);
      }
    }
    for (const s of u.silenceReview ?? []) {
      if (s.verdict !== "keep" || s.end - s.start < 0.4) continue;
      const mid = (s.start + s.end) / 2;
      if (!kept(u.assetId, mid) && mine.some((g) => g.to <= s.start + 0.3) && mine.some((g) => g.from >= s.end - 0.3)) {
        findings.push(`ช่วง ${f1(s.start)}–${f1(s.end)}s ควรเก็บไว้ (${s.reason.slice(0, 40)}) แต่ถูกตัดออก`);
      }
    }
    for (const c of [...(u.claims ?? [])].sort((a, b) => Number(b.risk === "high") - Number(a.risk === "high")))
      if (c.risk !== "low" && kept(u.assetId, (c.start + c.end) / 2)) warnings.push(`คำพูดที่อาจเป็นคำเคลมเสี่ยง: "${c.text.slice(0, 60)}"${c.note ? ` (${c.note.slice(0, 80)})` : ""}`);
  }

  // 3. User preferences compliance
  const captions = ops.filter((x) => x.tool === "captions");
  const mode = p?.captionMode ?? (o.brief?.captions.enabled ? o.brief.captions.mode : undefined);
  if (mode === "none" && captions.length) findings.push("ผู้ใช้ไม่ต้องการซับ แต่แผนมี op captions");
  if ((mode === "full-punchy" || mode === "full-clean") && !captions.length) findings.push(`ผู้ใช้เลือกซับแบบ ${mode} แต่แผนไม่มี op captions`);
  if (mode === "selective-focus" && captions.some((c) => !c.captionLines?.length)) findings.push("ผู้ใช้เลือกซับเฉพาะจุด (selective-focus) แต่แผนใส่ซับทั้งคลิป");
  if (p?.musicMode === "none" && ops.some((x) => x.tool === "music")) findings.push("ผู้ใช้ไม่ต้องการเพลง แต่แผนมี op music");
  const hasExistingMusic = (o.understanding ?? []).some((u) => u.hasExistingMusic);
  if (hasExistingMusic && p?.musicMode !== "upbeat" && ops.some((x) => x.tool === "music")) {
    findings.push("ฟุตเทจต้นฉบับมีเพลงคลออยู่แล้ว (hasExistingMusic=true) ให้ลบ op music ออกเพื่อไม่ให้เพลงตีกัน");
  }
  if (p && (p.sfxStyle === "none" || p.sfxIntensityPct <= 0) && ops.some((x) => x.tool === "sfx")) findings.push("ผู้ใช้ไม่ต้องการเสียงเอฟเฟกต์ แต่แผนมี op sfx");
  if (p?.illustrations && !p.illustrations.use && ops.some((x) => x.tool === "image" && !x.pictureId)) findings.push("ผู้ใช้ไม่ได้เลือกภาพประกอบ แต่แผนมี op image ที่ค้นหรือวาดภาพ");

  // 4. Illustrations presence when user explicitly enabled them
  const aiImages = ops.filter((x) => x.tool === "image" && !x.pictureId);
  if (p?.illustrations?.use && keptSeconds >= 12 && aiImages.length === 0) {
    findings.push("ผู้ใช้เลือกให้ใส่ภาพประกอบ (illustrations.use=true) แต่แผนไม่มี op image เลย — ให้เพิ่มภาพประกอบตอนพูดถึงวัตถุ โน้ตกลิ่น ฉาก หรือภาพจินตนาการบุคคลในคลิป");
  }

  // 5. Text coverage, deduplication & emoji restraint
  const texts = ops.filter((x) => x.tool === "text" && x.text);
  const products = (o.understanding ?? []).flatMap((u) => u.products ?? []);
  if (products.length && !texts.some((t) => t.preset === "product-header" || t.preset === "product-luxury")) {
    findings.push(`คลิปมีสินค้า ${products.length} ชิ้น แต่ไม่มีหัวข้อสินค้า (product-header / product-luxury)`);
  }
  if (o.brief?.compliance.disclosure && !texts.some((t) => /โฆษณา|สนับสนุน|sponsored|#ad\b/i.test(t.text!))) {
    findings.push("บรีฟให้เปิดเผยโฆษณา แต่ไม่มีข้อความ #โฆษณา / ได้รับการสนับสนุน");
  }
  // Duplicate overlapping identical texts (e.g. same product name drawn twice at 0:00)
  for (let i = 0; i < texts.length; i++) {
    const a = texts[i];
    const ka = normKey(a.text!);
    if (ka.length < 3) continue;
    for (let j = i + 1; j < texts.length; j++) {
      const b = texts[j];
      if (a.timeRef !== b.timeRef) continue;
      if (span(b).start < span(a).end - 0.1 && span(b).end > span(a).start + 0.1) {
        const kb = normKey(b.text!);
        if (kb === ka || (ka.length >= 6 && (kb.includes(ka) || ka.includes(kb)))) {
          findings.push(`มีข้อความซ้ำกันขึ้นพร้อมกันช่วง ${f1(a.start)}s ("${a.text!.slice(0, 28)}") — ให้เหลือเพียงชิ้นเดียว`);
          break;
        }
      }
    }
  }
  // Three or more texts stacked at the same spot
  for (let i = 0; i < texts.length; i++) {
    const a = texts[i];
    const same = texts.filter((b, j) => j !== i && b.timeRef === a.timeRef && (b.position ?? "top") === (a.position ?? "top") && span(b).start < span(a).end - 0.3 && span(b).end > span(a).start + 0.3);
    if (same.length >= 2) {
      findings.push(`ข้อความ ${same.length + 1} ชิ้นซ้อนกันที่ตำแหน่ง ${a.position ?? "top"} ช่วง ${f1(a.start)}s`);
      break;
    }
  }
  // Selective-focus full-clip coverage (prevent 55s empty desert!)
  if (mode === "selective-focus" && keptSeconds >= 25) {
    const minTexts = p?.textEnergy === "minimal-clean" ? Math.max(3, Math.floor(keptSeconds / 15)) : Math.max(5, Math.floor(keptSeconds / 9));
    if (texts.length < minTexts) {
      findings.push(`ผู้ใช้เลือกข้อความเน้นคำ (selective-focus) บนคลิปยาว ${f1(keptSeconds)} วิ แต่มี op text แค่ ${texts.length} ชิ้น — ให้เพิ่มคำเน้น/ป้ายโน้ตกระจายตลอดทั้งคลิปอย่างน้อย ${minTexts} ชิ้น`);
    } else {
      const lateTexts = texts.filter((t) => {
        const ts = tlStartOf(t);
        return ts !== null && ts > keptSeconds * 0.45;
      });
      if (lateTexts.length === 0) {
        findings.push(`ข้อความทั้งหมดกระจุกอยู่แค่ช่วงต้นคลิป ไม่มีข้อความเน้นเลยในครึ่งหลัง — ให้กระจายคำเน้น/ป้ายขยายความให้ครบถึงช่วงกลางและท้ายคลิป`);
      }
    }
  }
  // Emoji restraint check on video text
  const badEmojiTexts = texts.filter((t) => {
    const matches = t.text!.match(EMOJI_RE) ?? [];
    return matches.some((m) => !ALLOWED_EMOJI.has(m) && !ALLOWED_EMOJI.has(m.replace(/\uFE0F/g, ""))) || matches.length > 1;
  });
  if (badEmojiTexts.length >= 2) {
    findings.push(`มีข้อความใส่อีโมจิประดับ ${badEmojiTexts.length} ชิ้น (เช่น "${badEmojiTexts[0].text!.slice(0, 24)}") — ให้เอาอีโมจิออกแล้วใช้ !!!, ?!, >,< หรือ .. แทน`);
  }

  // 6. SFX coverage across the full clip
  const sfxOps = ops.filter((x) => x.tool === "sfx");
  const sfxPct = p?.sfxIntensityPct ?? 0;
  if (sfxPct >= 30 && keptSeconds >= 18) {
    const perMin = sfxPct >= 80 ? 14 : sfxPct >= 60 ? 9 : 5;
    const minSfx = Math.max(3, Math.floor((keptSeconds / 60) * perMin));
    if (sfxOps.length < minSfx) {
      findings.push(`ผู้ใช้เลือกเสียงเอฟเฟกต์ ${sfxPct}% บนคลิปยาว ${f1(keptSeconds)} วิ แต่มี op sfx แค่ ${sfxOps.length} จุด — ให้เพิ่ม SFX ซิงค์กับข้อความสำคัญ/ภาพประกอบ/จุดเปลี่ยนให้ได้อย่างน้อย ${minSfx} จุดกระจายตลอดคลิป`);
    } else if (keptSeconds >= 30) {
      const lateSfx = sfxOps.filter((x) => {
        const ts = tlStartOf(x);
        return ts !== null && ts > keptSeconds * 0.45;
      });
      if (lateSfx.length === 0) {
        findings.push(`เสียงเอฟเฟกต์ทั้งหมดกระจุกอยู่แค่ต้นคลิป ครึ่งหลังเงียบสนิท — ให้กระจาย SFX ซิงค์กับข้อความสำคัญในช่วงกลางและท้ายคลิปด้วย`);
      }
    }
  }

  // 7. User's own pictures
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
        if (own[i].timeRef === own[j].timeRef && span(own[i]).start < span(own[j]).end && span(own[j]).start < span(own[i]).end)
          findings.push(`รูปของผู้ใช้สองรูปซ้อนเวลากันช่วง ${f1(Math.max(own[i].start, own[j].start))}s`);
    for (const x of own) if (x.timeRef === "source" && !kept(x.assetId, x.start)) findings.push(`รูป ${x.pictureId} วางที่ ${f1(x.start)}s ซึ่งถูกตัดออกจากคลิป`);
  }

  // 8. User's own secondary overlay videos
  if (o.overlayIds?.length) {
    const ovs = ops.filter((x) => x.tool === "overlay" && x.overlayId);
    const placed = new Set(ovs.map((x) => x.overlayId!));
    const skipped = new Set((script.skippedOverlays ?? []).filter((s) => s.reason?.trim()).map((s) => s.overlayId));
    const forgotten = o.overlayIds.filter((id) => !placed.has(id) && !skipped.has(id));
    if (forgotten.length) findings.push(`คลิปฟุตเทจรองยังไม่ได้วางและไม่ได้บอกเหตุผล: ${forgotten.join(", ")}`);
    if (ovs.some((x) => !o.overlayIds!.includes(x.overlayId!))) findings.push("มี op overlay ที่อ้าง overlayId ซึ่งไม่อยู่ใน userOverlays");
    for (const x of ovs) if (x.timeRef === "source" && !kept(x.assetId, x.start)) findings.push(`คลิปรอง ${x.overlayId} วางที่ ${f1(x.start)}s ซึ่งถูกตัดออกจากคลิป`);
  }

  return { findings: [...new Set(findings)], warnings: [...new Set(warnings)].slice(0, 4) };
}
