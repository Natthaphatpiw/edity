"use client";

/** Up to four pictures of a job post: chosen together, sent one by one, taken out one by one. */
import { useRef, type Dispatch, type SetStateAction } from "react";
import { ImagePlus, X } from "lucide-react";
import { uploadPicture } from "@/lib/api/media";
import { JOB_IMAGES_MAX } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";

export interface PostPicture {
  key: string;
  /** what this browser shows: a stored picture opens only through the API, once the post is up */
  local: string;
  /** where it was stored; missing while it is on its way */
  url?: string;
  error?: string;
  file: File;
}

/** how the pictures stand, in a word for the send button */
export const sending = (p: PostPicture[]) => p.some((x) => !x.url && !x.error);

export function usePictureSend(userId: string | undefined, set: Dispatch<SetStateAction<PostPicture[]>>) {
  const put = (key: string, change: Partial<PostPicture>) => set((all) => all.map((x) => (x.key === key ? { ...x, ...change } : x)));
  const send = (p: PostPicture) => {
    if (!userId) return;
    put(p.key, { error: undefined });
    uploadPicture(p.file, userId, 1600).then(
      (url) => put(p.key, { url }),
      (e: Error) => put(p.key, { error: e.message }),
    );
  };
  return {
    again: send,
    add: (files: File[], room: number) => {
      const more = files.slice(0, room).map((file): PostPicture => ({ key: crypto.randomUUID(), local: URL.createObjectURL(file), file }));
      set((all) => [...all, ...more]);
      more.forEach(send);
    },
    drop: (p: PostPicture) => {
      set((all) => all.filter((x) => x.key !== p.key));
      URL.revokeObjectURL(p.local);
    },
  };
}

export function AddPictures({ count, onFiles }: { count: number; onFiles: (files: File[], room: number) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const room = JOB_IMAGES_MAX - count;
  return (
    <>
      <Button variant="line" size="sm" disabled={room <= 0} onClick={() => input.current?.click()}>
        <ImagePlus size={17} aria-hidden /> {count ? `รูป ${count}/${JOB_IMAGES_MAX}` : "ใส่รูป"}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        aria-label={`ใส่รูปได้ ${JOB_IMAGES_MAX} รูป`}
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])], room);
          e.target.value = "";
        }}
      />
    </>
  );
}

export function PictureRow({ value, onDrop, onAgain }: { value: PostPicture[]; onDrop: (p: PostPicture) => void; onAgain: (p: PostPicture) => void }) {
  if (!value.length) return null;
  const failed = value.filter((p) => p.error);
  return (
    <div>
      <ul className="grid grid-cols-4 gap-2">
        {value.map((p, i) => (
          <li key={p.key} className="relative aspect-square overflow-hidden rounded-2xl bg-n-100">
            {/* eslint-disable-next-line @next/next/no-img-element -- the file just chosen */}
            <img src={p.local} alt={`รูปที่ ${i + 1}`} className={cn("size-full object-cover", !p.url && "opacity-50")} />
            {!p.url && !p.error && (
              <span role="status" className="absolute inset-0 grid place-items-center">
                <Spinner size={22} />
                <span className="sr-only">กำลังอัปโหลดรูปที่ {i + 1}</span>
              </span>
            )}
            {p.error && (
              <button type="button" onClick={() => onAgain(p)} className="absolute inset-0 grid place-items-center text-sm font-medium text-ink">
                <span className="rounded-full bg-white px-3 py-1.5">ลองใหม่</span>
              </button>
            )}
            <button type="button" onClick={() => onDrop(p)} aria-label={`เอารูปที่ ${i + 1} ออก`} className="absolute right-0 top-0 grid size-11 place-items-center">
              <span className="grid size-7 place-items-center rounded-full bg-ink/70 text-white">
                <X size={15} aria-hidden />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {failed.length > 0 && (
        <p role="alert" className="mt-1.5 text-sm text-bad">
          {failed[0].error}
        </p>
      )}
    </div>
  );
}
