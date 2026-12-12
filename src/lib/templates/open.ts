"use client";

import { track } from "@/lib/site/track";
import { useEditor } from "@/lib/editor/store";
import { saveProject } from "@/lib/editor/persist";
import { importFile } from "@/lib/editor/media";
import { clearChat } from "@/lib/ai/chat-store";
import { resetAIMemory } from "@/lib/ai/pipeline-client";
import type { TemplateSpec } from "@/lib/ai/template-spec";
import { compileTemplate, emptySlots, fillSlot } from "./compile";

/**
 * Build the template into the editor. Files (if any) fill the slots in order;
 * slots without a file stay as placeholders to fill inside the editor.
 */
export async function openTemplateInEditor(spec: TemplateSpec, title: string, files: File[] = []) {
  track("template_use");
  let p = compileTemplate(spec, title);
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
  saveProject(p);
  return { project: p, errors, empty: emptySlots(p).length };
}
