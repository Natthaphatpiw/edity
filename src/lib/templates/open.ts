"use client";

import { api, getToken, quietly } from "@/lib/api/client";
import { track } from "@/lib/site/track";
import { useEditor } from "@/lib/editor/store";
import { saveProject } from "@/lib/editor/persist";
import { adoptDraft } from "@/lib/editor/projects";
import { importFile } from "@/lib/editor/media";
import { clearChat } from "@/lib/ai/chat-store";
import { resetAIMemory } from "@/lib/ai/pipeline-client";
import type { Project } from "@/lib/editor/types";
import type { TemplateSpec } from "@/lib/ai/template-spec";
import { compileTemplate, emptySlots, fillSlot } from "./compile";

/**
 * Build the template into the editor. Files (if any) fill the slots in order;
 * slots without a file stay as placeholders to fill inside the editor.
 */
export async function openTemplateInEditor(spec: TemplateSpec, title: string, files: File[] = [], templateId?: string) {
  track("template_use");
  // the clip remembers its template: finishing it is what pays the person who made it
  let p: Project = { ...compileTemplate(spec, title), ...(templateId ? { templateId } : {}) };
  const errors: string[] = [];
  for (const [i, f] of files.entries()) {
    const slot = emptySlots(p)[0];
    if (!slot) break;
    try {
      const a = await importFile(f);
      if (a.kind === "video") p = fillSlot(p, slot.id, a);
      else if (a.kind === "image") p = { ...p, assets: [...p.assets, a], clips: p.clips.map((c) => (c.id === slot.id && c.type === "image" ? { ...c, assetId: a.id } : c)) };
    } catch (e) {
      errors.push(`ไฟล์ที่ ${i + 1}: ${(e as Error).message}`);
    }
  }
  resetAIMemory();
  clearChat();
  const ed = useEditor.getState();
  ed.setPlaying(false);
  ed.replaceProject(p);
  await adoptDraft();
  if (!(await saveProject(p))) errors.push("บันทึกร่างในเครื่องไม่ได้ ตรวจพื้นที่ว่างก่อนปิดหน้านี้");
  return { project: p, errors, empty: emptySlots(p).length };
}

/** a clip was exported: counted for the site, and for the template it was made from */
export function countExport(p: Project) {
  track("export");
  if (p.templateId && getToken()) quietly(api(`/v1/templates/${encodeURIComponent(p.templateId)}/export`, { method: "POST" }));
}
