/**
 * The emails sign-in sends: one short code per email (Resend).
 *
 * Without RESEND_API_KEY the code is printed to the server log instead, in development only,
 * so sign-up can be tried locally without sending mail.
 */
import { Resend } from "resend";

export type CodeKind = "sign-in" | "email-verification" | "forget-password" | "change-email";

const COPY: Record<CodeKind, { subject: string; lead: string }> = {
  "sign-in": { subject: "รหัสเข้าสู่ระบบ Edity", lead: "ใช้รหัสนี้เพื่อเข้าสู่ระบบ Edity" },
  "email-verification": { subject: "รหัสยืนยันอีเมล Edity", lead: "ใช้รหัสนี้เพื่อยืนยันอีเมลและเปิดบัญชี Edity" },
  "forget-password": { subject: "รหัสตั้งรหัสผ่านใหม่ Edity", lead: "ใช้รหัสนี้เพื่อตั้งรหัสผ่านใหม่ของบัญชี Edity" },
  "change-email": { subject: "รหัสยืนยันอีเมลใหม่ Edity", lead: "ใช้รหัสนี้เพื่อยืนยันอีเมลใหม่ของบัญชี Edity" },
};

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',-apple-system,'Segoe UI',Tahoma,sans-serif";

function html(code: string, lead: string, minutes: number) {
  // tables and inline styles only: mail clients ignore the rest
  return `<!doctype html>
<html lang="th">
<body style="margin:0;padding:0;background:#f4f6f8;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;padding:32px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border:1px solid #e3e7ec;border-radius:14px;">
<tr><td style="padding:28px 28px 8px;font-family:${FONT};font-size:20px;font-weight:700;color:#16191d;">Edity</td></tr>
<tr><td style="padding:0 28px;font-family:${FONT};font-size:15px;line-height:1.7;color:#16191d;">${lead}</td></tr>
<tr><td style="padding:18px 28px 6px;">
<div style="font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:8px;color:#16191d;background:#eef9ff;border:1px solid #bfe8ff;border-radius:10px;padding:14px 8px;text-align:center;">${code}</div>
</td></tr>
<tr><td style="padding:8px 28px 0;font-family:${FONT};font-size:13px;line-height:1.7;color:#5b6570;">รหัสใช้ได้ ${minutes} นาที และใช้ได้ครั้งเดียว</td></tr>
<tr><td style="padding:14px 28px 26px;font-family:${FONT};font-size:13px;line-height:1.7;color:#5b6570;">ถ้าคุณไม่ได้ขอรหัสนี้ ไม่ต้องทำอะไร บัญชีของคุณยังปลอดภัย และอย่าส่งรหัสนี้ให้ใคร ทีม Edity จะไม่ขอรหัสจากคุณ</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

let client: Resend | null = null;

export const emailReady = () => !!process.env.RESEND_API_KEY || process.env.NODE_ENV !== "production";

export async function sendCodeEmail(o: { to: string; code: string; kind: CodeKind; minutes: number }): Promise<void> {
  const copy = COPY[o.kind];
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    console.info(`[auth] ${o.kind} code for ${o.to}: ${o.code}  (no RESEND_API_KEY: printed instead of emailed)`);
    return;
  }
  client ??= new Resend(key);
  const { error } = await client.emails.send({
    // onboarding@resend.dev only delivers to the Resend account's own address: verify a domain for real users
    from: process.env.EMAIL_FROM?.trim() || "Edity <onboarding@resend.dev>",
    to: o.to,
    // the code leads, so it shows in the phone's notification
    subject: `${o.code} คือ${copy.subject}`,
    html: html(o.code, copy.lead, o.minutes),
    text: `${copy.lead}\n\n${o.code}\n\nรหัสใช้ได้ ${o.minutes} นาที และใช้ได้ครั้งเดียว\nถ้าคุณไม่ได้ขอรหัสนี้ ไม่ต้องทำอะไร`,
  });
  if (error) throw new Error(`Resend: ${error.name ?? "error"} ${error.message ?? ""}`.trim());
}
