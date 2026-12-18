"use client";

/** An old post, from a Facebook group say, read by the AI into the fields of a job. Only what the text says is filled in. */
import { useRef, useState } from "react";
import { api, newRunId } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { JobTextDraft } from "@/lib/api/types";
import { tooShort } from "@/lib/util/checks";
import { Button } from "@/components/ui/Button";
import { Field, areaClass } from "@/components/workspace/form";
import { Modal } from "@/components/workspace/Modal";
import { AiProblem } from "./shared";

const MAX = 6000;

export function OldPost({ onRead, onClose }: { onRead: (draft: JobTextDraft) => void; onClose: () => void }) {
  const refreshCredits = useSession((s) => s.refreshCredits);
  const [text, setText] = useState("");
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  /** the same text again (the answer was lost on the way) is the same work, and paid for once */
  const run = useRef({ text: "", id: "" });
  const short = tooShort(text, 20);

  const read = async (e: React.FormEvent) => {
    e.preventDefault();
    setAsked(true);
    if (short || busy) return;
    const words = text.trim();
    if (run.current.text !== words) run.current = { text: words, id: newRunId() };
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ draft: JobTextDraft }>("/v1/ai-tools/job-from-text", { body: { text: words }, headers: { "x-edity-run": run.current.id, "x-edity-step": "job-text" } });
      void refreshCredits();
      onRead(r.draft);
    } catch (er) {
      setErr(er);
      setBusy(false);
    }
  };
  const error = asked && short ? short : null;
  return (
    <Modal title="วางโพสต์เดิม" sub="AI จะแยกรายละเอียด งบ จำนวนคน และกำหนดส่งลงช่องให้ แก้ได้ก่อนลงประกาศ" onClose={onClose} busy={busy}>
      <form onSubmit={read} noValidate className="grid grid-cols-1 gap-4">
        <Field label="ข้อความในโพสต์" error={error} errorId="old-post-e" count={`${text.length.toLocaleString("th-TH")}/${MAX.toLocaleString("th-TH")}`}>
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX))}
            rows={9}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? "old-post-e" : undefined}
            className={areaClass}
          />
        </Field>
        <AiProblem error={err} />
        <div>
          <Button type="submit" busy={busy} className="w-full">
            แยกลงช่องให้
          </Button>
          <p className="mt-2 text-center text-sm text-ink-2">ใช้เครดิตตามจริง</p>
        </div>
      </form>
    </Modal>
  );
}
