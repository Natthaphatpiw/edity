"use client";

/**
 * น้อง Edity, the editor's helper: the little figure that walks about, and the chat window it
 * opens. Put away with its close button; the top bar brings it back (useAssistant().show()).
 */
import { useEffect, useRef } from "react";
import { useAssistant } from "@/lib/editor/assistant-store";
import { ChatWindow } from "./assistant/ChatWindow";
import { Pet } from "./assistant/Pet";

export function Assistant() {
  const ready = useAssistant((s) => s.ready);
  const hidden = useAssistant((s) => s.hidden);
  const pet = useRef<HTMLButtonElement>(null);

  // the saved choices live in the browser; nothing is drawn until they are read
  useEffect(() => {
    useAssistant.getState().hydrate();
  }, []);

  if (!ready) return null;
  return (
    <>
      {!hidden && <Pet buttonRef={pet} />}
      <ChatWindow petRef={pet} />
    </>
  );
}
