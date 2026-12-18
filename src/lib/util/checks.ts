"use client";

import { useId, useRef, useEffect, useState, type FocusEvent } from "react";

/** A problem in words, or nothing. Each check lets an empty field pass: whether it must be filled is said by the form. */
type Problem = string | null | undefined | false;

const filled = (v: string) => v.trim().length > 0;
export const badEmail = (v: string): Problem => filled(v) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) && "อีเมลยังไม่ครบ เช่น name@gmail.com";
/** Thai numbers: 9 or 10 digits from 0, or the same after 66. A number from abroad starts with + */
export const badPhone = (v: string): Problem => filled(v) && !/^(0\d{8,9}|66\d{8,9}|\+\d{8,15})$/.test(v.replace(/[\s-]/g, "")) && "เบอร์โทรต้องมี 9 ถึง 10 หลัก ขึ้นต้นด้วย 0";
export const badLink = (v: string): Problem => filled(v) && !/^https?:\/\/[^\s<>"']+\.[^\s<>"']+$/i.test(v.trim()) && "ลิงก์ต้องขึ้นต้นด้วย https://";
/** a site typed without https:// is fine where the server adds it */
export const badSite = (v: string): Problem => filled(v) && !/^(https?:\/\/)?[^\s<>"'/]+\.[^\s<>"']{2,}$/i.test(v.trim()) && "ใส่ลิงก์เต็ม เช่น shopee.co.th/ชื่อร้าน";
/** one field for a LINE ID, a phone number or an email: only what is clearly a number or an address is checked */
export const badContact = (v: string): Problem => (/^[\d\s+-]+$/.test(v) ? badPhone(v) : /^[^\s@]+@/.test(v.trim()) ? badEmail(v) : null);
/** "อีก 12 ตัวอักษร" while a text is shorter than `min` */
export const tooShort = (v: string, min: number): Problem => v.trim().length < min && (filled(v) ? `สั้นไป เขียนอีก ${min - v.trim().length} ตัวอักษร` : `เขียนอย่างน้อย ${min} ตัวอักษร`);

/** long enough for a press of the send button to land before a message moves the page under it */
const AFTER_BLUR_MS = 150;

/**
 * When a form says what is wrong: not before the reader has left a field they typed in, and from then on
 * while they type. Pressing send shows everything (`showAll`), or one step of a long form (`show`).
 * `atOnce`: wrong beyond doubt before the field is left, like a name the server says is taken.
 *
 *   const c = useChecks({ email: badEmail(f.email) });
 *   <Field label="อีเมล" {...c.field("email")}><input {...c.input("email")} … /></Field>
 */
export function useChecks<K extends string>(problems: Partial<Record<K, Problem>>, atOnce: K[] = []) {
  const id = useId();
  const [left, setLeft] = useState<Partial<Record<K, boolean>>>({});
  const [all, setAll] = useState(false);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const waiting = timers.current;
    return () => waiting.forEach(clearTimeout);
  }, []);
  const error = (k: K): string | null => ((all || left[k] || atOnce.includes(k)) && (problems[k] as string)) || null;
  return {
    ok: !Object.values(problems).some(Boolean),
    /** what is said about a field now */
    error,
    /** whether a field is wrong, said or not */
    wrong: (k: K) => !!problems[k],
    /** for the Field */
    field: (k: K) => ({ error: error(k), errorId: `${id}${k}` }),
    /** for the input, NumberInput or textarea inside it */
    input: (k: K) => ({
      "aria-invalid": !!error(k) || undefined,
      "aria-describedby": error(k) ? `${id}${k}` : undefined,
      onBlur: (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        // somebody who only passed through an empty field has done nothing wrong yet
        if (!e.target.value.trim() || left[k]) return;
        const t = setTimeout(() => {
          timers.current.delete(t);
          setLeft((s) => ({ ...s, [k]: true }));
        }, AFTER_BLUR_MS);
        timers.current.add(t);
      },
    }),
    showAll: () => setAll(true),
    show: (keys: K[]) => setLeft((s) => ({ ...s, ...Object.fromEntries(keys.map((k) => [k, true])) })),
    /** a fresh form: nothing has been said yet */
    reset: () => {
      setAll(false);
      setLeft({});
    },
  };
}
