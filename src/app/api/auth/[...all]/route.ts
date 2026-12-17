import { toNextJsHandler } from "better-auth/next-js";
import { authMissing, getAuth } from "@/lib/auth";
import { phoneLogin, phoneCallback } from "@/lib/phone-login";
import { inThai } from "@/lib/auth-errors";

/** every Better Auth endpoint: /api/auth/sign-in/email, /api/auth/callback/google, … */
const handler = async (request: Request) => {
  const missing = authMissing();
  if (missing.length) {
    console.error(`[auth] not configured: set ${missing.join(", ")}`);
    return Response.json({ message: "ระบบสมาชิกยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์", code: "AUTH_NOT_CONFIGURED" }, { status: 503 });
  }
  const mobile = await phoneLogin(request);
  if (mobile) return mobile;
  return inThai(await phoneCallback(request, await getAuth().handler(request)));
};

export const { GET, POST } = toNextJsHandler(handler);
