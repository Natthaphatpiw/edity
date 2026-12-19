/**
 * Reading a stored file: 8 MB at a time, so a line that drops costs a piece and not the file, and no answer takes
 * the server longer than it may (five minutes).
 */
const PIECE = 8 * 1024 * 1024;
/**
 * A line that brings nothing for this long is left; what it brought stays. A stuck one took 7 to 22 seconds to come
 * back where a new one mostly took 1 to 3. Each try waits longer, for a server that is only slow to begin.
 */
const QUIET = 6_000;
/**
 * So is one that brings less than this many bytes a second over such a time. About one line in five between Bangkok
 * and Singapore stays at 150 KB a second for as long as it lives: 20 MB took 130 seconds on it and 23 on the next.
 * Where every line is slow the wait doubles each time, up to a minute, so a slow network is not kept busy with new lines.
 */
const SLOW = 256 * 1024;

/** `bytes`: how long the file is, when that is known. `onBytes`: how much is here */
export async function downloadFile(url: string, o: { bytes?: number; signal?: AbortSignal; onBytes?: (n: number) => void } = {}): Promise<Blob> {
  const parts: Blob[] = [];
  let at = 0;
  let type = "";
  let patience = QUIET;
  // a browser keeps one line for requests with cookies and one for those without: this is the only way to ask for the other.
  // The API reads no cookies, so both get the same answer
  let other = false;
  for (let tries = 0, whole = o.bytes || Infinity; at < whole; ) {
    const stop = new AbortController();
    const giveUp = () => stop.abort();
    const room: BlobPart[] = [];
    let came = 0;
    let gone = false;
    let slow = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const listen = () => {
      clearTimeout(quiet);
      quiet = setTimeout(giveUp, QUIET * (tries + 1));
    };
    o.signal?.throwIfAborted();
    o.signal?.addEventListener("abort", giveUp, { once: true });
    try {
      listen();
      const asked = Math.min(whole, at + PIECE) - at;
      const r = await fetch(url, { headers: { range: `bytes=${at}-${at + asked - 1}` }, credentials: other ? "include" : "omit", signal: stop.signal });
      // the last piece ended exactly where the file does
      if (r.status === 416 && at && !o.bytes) break;
      gone = r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429;
      if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
      type ||= r.headers.get("content-type") ?? "";
      // a server that sends the whole file anyway
      if (r.status === 200) {
        parts.length = 0;
        at = 0;
      }
      const body = r.body.getReader();
      let since = performance.now();
      let then = 0;
      for (let next = await body.read(); !next.done; next = await body.read()) {
        room.push(next.value);
        came += next.value.length;
        o.onBytes?.(at + came);
        listen();
        const took = performance.now() - since;
        if (took < patience) continue;
        // a server that sends the whole file anyway would begin again
        slow = r.status === 206 && came - then < (SLOW * took) / 1000;
        patience = slow ? Math.min(60_000, patience * 2) : QUIET;
        if (slow) {
          giveUp();
          throw new Error("slow");
        }
        since = performance.now();
        then = came;
      }
      if (!came) throw new Error("empty");
      if (r.status === 200 || (!o.bytes && came < asked)) whole = at + came;
    } catch (e) {
      o.signal?.throwIfAborted();
      if (gone || (!came && ++tries > 3)) throw e;
      other = !other;
      if (!slow) await new Promise((done) => setTimeout(done, 1000 * Math.max(1, tries)));
    } finally {
      clearTimeout(quiet);
      o.signal?.removeEventListener("abort", giveUp);
    }
    if (came) {
      parts.push(new Blob(room));
      at += came;
      tries = 0;
    }
  }
  return new Blob(parts, { type });
}
