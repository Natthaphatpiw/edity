/**
 * A Thai keyboard has no é, so people type the mark after the letter: "senae'" for "senaé",
 * "Lanco^me" for "Lancôme", "Espan~a" for "España". This finds those spots so the editor can
 * offer to put the mark on the letter. It never changes text on its own: English contractions
 * ("we're", "Joe's", "I'm") and quoted words ('hello') are left out, and the user sees the
 * result before taking it.
 */

const MARKS: Record<string, string> = { "'": "́", "’": "́", "`": "̀", "^": "̂", "~": "̃" };
const TAKES: Record<string, RegExp> = {
  "́": /[aeiouyAEIOUY]/,
  "̀": /[aeiouAEIOU]/,
  "̂": /[aeiouAEIOU]/,
  "̃": /[anoANO]/,
};
/** what follows the apostrophe in English contractions and possessives */
const CONTRACTION = /^(?:re|ll|d|ve|s|m|t)(?!\p{L})/iu;
const LETTER = /\p{L}/u;

export interface TypedAccent {
  /** what was typed, e.g. "e'" */
  typed: string;
  /** the letter it stands for, e.g. "é" */
  letter: string;
}

/** the text with every typed-after mark put on its letter, and the pairs that changed */
export function typedAccents(text: string): { result: string; pairs: TypedAccent[] } {
  const pairs: TypedAccent[] = [];
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const mark = MARKS[text[i + 1] ?? ""];
    if (!mark || !TAKES[mark].test(ch)) {
      out += ch;
      continue;
    }
    const after = text.slice(i + 2);
    if (mark === "́" && CONTRACTION.test(after)) {
      out += ch;
      continue;
    }
    // a word opened by a quote ('hello') closes with the same quote, so that one is punctuation
    let s = i;
    while (s > 0 && LETTER.test(text[s - 1])) s--;
    const opener = text[s - 1];
    if ((opener === "'" || opener === "‘" || opener === "`") && !LETTER.test(after[0] ?? "")) {
      out += ch;
      continue;
    }
    const letter = (ch + mark).normalize("NFC");
    if (letter.length !== 1) {
      out += ch;
      continue;
    }
    pairs.push({ typed: ch + text[i + 1], letter });
    out += letter;
    i++;
  }
  return { result: out, pairs };
}

/** "e' เป็น é" for the first few changes, for a button label */
export function typedAccentsLabel(pairs: TypedAccent[]): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const p of pairs) {
    if (seen.has(p.typed)) continue;
    seen.add(p.typed);
    parts.push(`${p.typed} เป็น ${p.letter}`);
  }
  return parts.slice(0, 3).join(", ") + (parts.length > 3 ? " และอื่น ๆ" : "");
}
