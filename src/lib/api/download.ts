/**
 * Reading a stored file: 8 MB at a time, so a line that drops costs a piece and not the file, and no answer takes
 * the server longer than it may (five minutes).
 */
const PIECE = 8 * 1024 * 1024;
/** a connection that brings nothing for this long is dropped and asked again; what it brought stays */
const QUIET = 15_000;

/** `bytes`: how long the file is, when that is known. `onBytes`: how much is here */
export async function downloadFile(url: string, o: { bytes?: number; signal?: AbortSignal; onBytes?: (n: number) => void } = {}): Promise<Blob> {
  const parts: Blob[] = [];
  let at = 0;
  let type = "";
  for (let tries = 0, whole = o.bytes || Infinity; at < whole; ) {
    const stop = new AbortController();
    const giveUp = () => stop.abort();
    const room: BlobPart[] = [];
    let came = 0;
    let gone = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const listen = () => {
      clearTimeout(quiet);
      quiet = setTimeout(giveUp, QUIET);
    };
    o.signal?.throwIfAborted();
    o.signal?.addEventListener("abort", giveUp, { once: true });
    try {
      listen();
      const asked = Math.min(whole, at + PIECE) - at;
      const r = await fetch(url, { headers: { range: `bytes=${at}-${at + asked - 1}` }, signal: stop.signal });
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
      for (let next = await body.read(); !next.done; next = await body.read()) {
        room.push(next.value);
        came += next.value.length;
        o.onBytes?.(at + came);
        listen();
      }
      if (!came) throw new Error("empty");
      if (r.status === 200 || (!o.bytes && came < asked)) whole = at + came;
    } catch (e) {
      o.signal?.throwIfAborted();
      if (gone || (!came && ++tries > 3)) throw e;
      await new Promise((done) => setTimeout(done, 1000 * Math.max(1, tries)));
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
