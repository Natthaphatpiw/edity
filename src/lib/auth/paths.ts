/**
 * Every /auth/<path> screen (Better Auth UI's views plus the emailed-code one) and its heading.
 * Each has a page file under src/app/(site)/auth/ with the same title.
 */
export const AUTH_TITLES: Record<string, string> = {
  "sign-in": "เข้าสู่ระบบ",
  "sign-up": "สมัครสมาชิก",
  "email-otp": "เข้าสู่ระบบด้วยรหัสทางอีเมล",
  "forgot-password": "ลืมรหัสผ่าน",
  "reset-password": "ตั้งรหัสผ่านใหม่",
  "reset-link-sent": "ตรวจอีเมลของคุณ",
  "verify-email": "ยืนยันอีเมล",
  "sign-out": "ออกจากระบบ",
  callback: "กำลังเข้าสู่ระบบ",
  redirect: "กำลังเข้าสู่ระบบ",
  error: "เข้าสู่ระบบไม่สำเร็จ",
};

/** the screens someone lands on to get in; the rest are steps inside a flow and stand alone */
export const AUTH_ENTRY = new Set(["sign-in", "sign-up", "email-otp"]);

/** only a path on this site is accepted as the place to go after signing in */
export const safeNext = (v: string | null | undefined) => (v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : undefined);
