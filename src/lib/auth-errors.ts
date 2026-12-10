/**
 * Better Auth answers errors in English. The sign-in screens show the server's message as it
 * is, so /api/auth swaps it for Thai by error code on the way out (the code itself is kept).
 */
const GENERIC = "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง";

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
  INVALID_PASSWORD: "รหัสผ่านไม่ถูกต้อง",
  INVALID_EMAIL: "อีเมลดูไม่ถูกต้อง",
  USER_ALREADY_EXISTS: "อีเมลนี้มีบัญชีอยู่แล้ว เข้าสู่ระบบ หรือกดลืมรหัสผ่านเพื่อตั้งรหัสใหม่",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "อีเมลนี้มีบัญชีอยู่แล้ว เข้าสู่ระบบ หรือกดลืมรหัสผ่านเพื่อตั้งรหัสใหม่",
  EMAIL_NOT_VERIFIED: "ยังไม่ได้ยืนยันอีเมล ใส่รหัสที่ส่งไปทางอีเมลก่อน",
  PASSWORD_TOO_SHORT: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร",
  PASSWORD_TOO_LONG: "รหัสผ่านยาวเกินไป",
  USER_NOT_FOUND: "ไม่พบบัญชีนี้",
  USER_EMAIL_NOT_FOUND: "ไม่พบอีเมลของบัญชีนี้",
  INVALID_OTP: "รหัสไม่ถูกต้อง ตรวจอีกครั้งหรือขอรหัสใหม่",
  OTP_EXPIRED: "รหัสหมดอายุแล้ว ขอรหัสใหม่",
  TOO_MANY_ATTEMPTS: "ใส่รหัสผิดหลายครั้งเกินไป ขอรหัสใหม่",
  INVALID_TOKEN: "ลิงก์หรือรหัสนี้ใช้ไม่ได้แล้ว ขอใหม่อีกครั้ง",
  TOKEN_EXPIRED: "ลิงก์หรือรหัสนี้หมดอายุแล้ว ขอใหม่อีกครั้ง",
  SESSION_EXPIRED: "เข้าสู่ระบบอีกครั้งเพื่อทำรายการนี้",
  SESSION_NOT_FRESH: "เพื่อความปลอดภัย เข้าสู่ระบบอีกครั้งก่อนทำรายการนี้",
  FAILED_TO_GET_SESSION: "เข้าสู่ระบบอีกครั้งเพื่อทำรายการนี้",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "บัญชีนี้ยังไม่ได้ตั้งรหัสผ่าน กดลืมรหัสผ่านเพื่อตั้งรหัส",
  PASSWORD_ALREADY_SET: "บัญชีนี้ตั้งรหัสผ่านไว้แล้ว",
  FAILED_TO_UNLINK_LAST_ACCOUNT: "ต้องเหลือวิธีเข้าสู่ระบบอย่างน้อยหนึ่งวิธี",
  SOCIAL_ACCOUNT_ALREADY_LINKED: "บัญชีนี้เชื่อมกับผู้ใช้อื่นอยู่แล้ว",
  LINKED_ACCOUNT_ALREADY_EXISTS: "บัญชีนี้เชื่อมอยู่แล้ว",
  ACCOUNT_NOT_FOUND: "ไม่พบบัญชีที่เชื่อมไว้",
  EMAIL_ALREADY_VERIFIED: "อีเมลนี้ยืนยันแล้ว",
  EMAIL_CAN_NOT_BE_UPDATED: "เปลี่ยนอีเมลไม่ได้",
  EMAIL_MISMATCH: "อีเมลไม่ตรงกับบัญชีนี้",
  CHANGE_EMAIL_DISABLED: "ยังเปลี่ยนอีเมลไม่ได้",
  PROVIDER_NOT_FOUND: "วิธีเข้าสู่ระบบนี้ยังไม่เปิดใช้",
  FAILED_TO_GET_USER_INFO: "อ่านข้อมูลจากผู้ให้บริการไม่ได้ ลองใหม่อีกครั้ง",
  FAILED_TO_CREATE_USER: "สร้างบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง",
  FAILED_TO_CREATE_SESSION: "เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง",
  FAILED_TO_UPDATE_USER: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง",
  FAILED_TO_CREATE_VERIFICATION: "ส่งรหัสไม่สำเร็จ ลองใหม่อีกครั้ง",
  VALIDATION_ERROR: "ข้อมูลที่กรอกไม่ถูกต้อง ตรวจอีกครั้ง",
  MISSING_FIELD: "กรอกข้อมูลให้ครบก่อน",
  INVALID_ORIGIN: "เปิดหน้านี้จากเว็บ Edity โดยตรงแล้วลองใหม่",
  MISSING_OR_NULL_ORIGIN: "เปิดหน้านี้จากเว็บ Edity โดยตรงแล้วลองใหม่",
};

const THAI = /[฀-๿]/;

export async function inThai(res: Response): Promise<Response> {
  if (res.status < 400 || !res.headers.get("content-type")?.includes("application/json")) return res;
  const body = (await res
    .clone()
    .json()
    .catch(() => null)) as { code?: string; message?: string } | null;
  if (!body || typeof body !== "object") return res;
  // messages written here (src/lib/auth.ts) are Thai already
  if (typeof body.message === "string" && THAI.test(body.message)) return res;
  const message =
    (body.code && MESSAGES[body.code]) || (res.status === 429 ? "ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่" : res.status >= 500 ? "ระบบสมาชิกขัดข้องชั่วคราว ลองใหม่อีกครั้ง" : GENERIC);
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  return new Response(JSON.stringify({ ...body, message }), { status: res.status, statusText: res.statusText, headers });
}
