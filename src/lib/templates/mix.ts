import type { Template } from "@/lib/api/types";

/** Edity's own first styles are all shown on one and the same take */
const SAME_TAKE = /\/tpl\/(capcut|cinema|full|glitch|meme|minimal|paper|podcast|punch|scrapbook|tutor)\./;
export const sameTake = (t: Pick<Template, "cover">) => SAME_TAKE.test(t.cover);

/** made by Edity under the name of a sample creator (`cr_…`); what a person publishes carries their account (`usr_…`) */
export const isSample = (t: Pick<Template, "source" | "author">) => t.source === "community" && !t.author.id.startsWith("usr_");

/** spreads the covers that share a take through the list, two or three others between them, so a page of templates looks like its templates */
export function mixCovers(all: Template[]): Template[] {
  const same = all.filter(sameTake);
  const rest = all.filter((t) => !sameTake(t));
  if (!same.length || !rest.length) return all;
  const out: Template[] = [];
  for (let n = 0; same.length || rest.length; n++) {
    if (same.length) out.push(same.shift()!);
    out.push(...rest.splice(0, n % 2 ? 2 : 3));
  }
  return out;
}

/** the first template of each kind, then the others, with at most one cover of the shared take up front */
export function onePerKind(all: Template[], n: number): Template[] {
  const kinds = new Set<string>();
  let shown = false;
  const first = all.filter((t) => {
    const same = sameTake(t);
    if (kinds.has(t.category) || (same && shown)) return false;
    shown ||= same;
    kinds.add(t.category);
    return true;
  });
  return [...first, ...all.filter((t) => !first.includes(t))].slice(0, n);
}
