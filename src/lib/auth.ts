/**
 * Sign-in for Edity: Better Auth, running inside this Next.js app (/api/auth/*).
 *
 * It lives here and not in edity_backend so its cookies are first-party on the web origin:
 * Google sign-in and "stay signed in" then work in every browser with no proxying.
 *
 * It shares the backend's Postgres. Accounts are the backend's own `users` table (Better Auth
 * writes id, name, email, email_verified, image; the backend owns role, status and credits),
 * and sessions are `auth_sessions`, which the backend reads to turn the session token the
 * browser sends as `Authorization: Bearer …` into a user. Tables: edity_backend/supabase/schema.sql.
 *
 * Server only. DATABASE_URL and the other secrets here must never be NEXT_PUBLIC_*.
 */
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { sendCodeEmail } from "./auth-email";
import { authMethods } from "./auth-methods";

/** minutes an emailed code stays valid */
const CODE_MINUTES = 10;
/** codes one address / one network may be sent per day (on top of Better Auth's per-minute limits) */
const CODES_PER_EMAIL = 12;
const CODES_PER_IP = 60;
/** days the per-address and per-IP send counters are kept after the day they count */
const KEEP_COUNTERS_DAYS = 7;
/** days a request-limiter row (keyed by IP and path) is kept after its last request */
const KEEP_RATE_LIMITS_DAYS = 1;

const PREFIX: Record<string, string> = { user: "usr", users: "usr", session: "ses", account: "acc", verification: "ver" };

const baseURL = () =>
  (
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
  ).replace(/\/+$/, "");

/** trust the configured site origin plus its www/apex sibling so domain switches never hit INVALID_ORIGIN */
const trustedOrigins = () => {
  const out = new Set<string>([baseURL()]);
  for (const raw of [
    process.env.BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "",
  ]) {
    const v = raw?.trim().replace(/\/+$/, "");
    if (!v) continue;
    out.add(v);
    try {
      const u = new URL(v);
      if (u.hostname.startsWith("www.")) out.add(`${u.protocol}//${u.hostname.slice(4)}`);
      else if (u.hostname !== "localhost" && !u.hostname.endsWith(".vercel.app")) out.add(`${u.protocol}//www.${u.hostname}`);
    } catch {
      /* ignore invalid URL */
    }
  }
  return [...out];
};

/** what is still missing before sign-in can work (empty = ready) */
export function authMissing(): string[] {
  const missing: string[] = [];
  if (!process.env.DATABASE_URL) missing.push("DATABASE_URL");
  if (!process.env.BETTER_AUTH_SECRET && process.env.NODE_ENV === "production") missing.push("BETTER_AUTH_SECRET");
  return missing;
}


function create() {
  const url = process.env.DATABASE_URL ?? "";
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();
  const pool = new Pool({
    connectionString: url,
    // serverless: a few connections per instance, through Supabase's transaction pooler (port 6543)
    max: 3,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
    // Supabase accepts TLS on every endpoint (its certificate chain is not in Node's store); a local Postgres usually has none
    ssl: /supabase\.(co|com)$/.test(host) ? { rejectUnauthorized: false } : undefined,
  });
  pool.on("error", (e) => console.error("[auth] database connection:", e.message));

  /** counts one send against a daily limit; false = over it. A missing table never blocks sign-in. */
  const underDailyLimit = async (subject: string, max: number) => {
    try {
      const { rows } = await pool.query<{ count: number }>(
        `insert into usage_counters (subject, day, kind, count)
         values ($1, (now() at time zone 'Asia/Bangkok')::date, 'auth-code', 1)
         on conflict (subject, day, kind) do update set count = usage_counters.count + 1
         returning count`,
        [subject],
      );
      return (rows[0]?.count ?? 0) <= max;
    } catch (e) {
      console.error("[auth] could not count a sent code:", e instanceof Error ? e.message : e);
      return true;
    }
  };

  /**
   * Deletes IP addresses nobody needs any more. Runs when someone signs in, so no scheduler is
   * needed. An ended session keeps its row (the admin console reads "last seen" from it) but loses
   * its IP and browser. Never blocks a sign-in.
   */
  const forgetOldAddresses = async () => {
    try {
      await pool.query(
        `with counters as (delete from usage_counters where day < (now() at time zone 'Asia/Bangkok')::date - $1::int),
              limits as (delete from auth_rate_limits where last_request < $2::bigint),
              codes as (delete from auth_verifications where expires_at < now() - interval '1 day')
         update auth_sessions set ip_address = null, user_agent = null
         where expires_at < now() and (ip_address is not null or user_agent is not null)`,
        [KEEP_COUNTERS_DAYS, Date.now() - KEEP_RATE_LIMITS_DAYS * 86_400_000],
      );
    } catch (e) {
      console.error("[auth] could not delete old IP addresses:", e instanceof Error ? e.message : e);
    }
  };

  const google = authMethods().google;

  return betterAuth({
    appName: "Edity",
    baseURL: baseURL(),
    trustedOrigins: trustedOrigins(),
    secret: process.env.BETTER_AUTH_SECRET,
    database: pool,

    user: {
      modelName: "users",
      fields: { emailVerified: "email_verified", createdAt: "created_at", updatedAt: "updated_at" },
      // role, status and credits are deliberately not declared here: Better Auth can neither
      // read nor write them, so nothing a browser sends to /api/auth can change them
    },
    session: {
      modelName: "auth_sessions",
      fields: { userId: "user_id", expiresAt: "expires_at", ipAddress: "ip_address", userAgent: "user_agent", createdAt: "created_at", updatedAt: "updated_at" },
      // stay signed in for 30 days, renewed while the account is in use
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    account: {
      modelName: "auth_accounts",
      fields: {
        accountId: "account_id",
        providerId: "provider_id",
        userId: "user_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      // the same person signing in with Google and with a password is one account.
      // Google proves the address, and Better Auth only links into a local account whose
      // email is already verified, so nobody can pre-register someone else's address.
      accountLinking: { enabled: true, trustedProviders: ["google"] },
      // Google's access and refresh tokens are stored encrypted (key: BETTER_AUTH_SECRET). Rows from
      // before this was on are replaced at that person's next Google sign-in.
      encryptOAuthTokens: true,
    },
    verification: {
      modelName: "auth_verifications",
      fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" },
    },

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      // a new password signs every other device out
      revokeSessionsOnPasswordReset: true,
    },
    emailVerification: {
      sendOnSignUp: true,
      // signing in before the email was verified sends a fresh code instead of a dead end
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
    },
    socialProviders: google
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, prompt: "select_account" } }
      : {},

    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: 5,
        // a leaked database row is not a usable code
        storeOTP: "hashed",
        // email verification and password reset use a typed code, not a link: it works when the
        // mail opens in another app or on another device than the one signing in
        overrideDefaultEmailVerification: true,
        sendVerificationOnSignUp: true,
        changeEmail: { enabled: true },
        async sendVerificationOTP({ email, otp, type }, ctx) {
          const ip = ctx?.request ? (ctx.request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "") : "";
          const ok = (await underDailyLimit(`email:${email.toLowerCase()}`, CODES_PER_EMAIL)) && (!ip || (await underDailyLimit(`ip:${ip}`, CODES_PER_IP)));
          if (!ok) throw new APIError("TOO_MANY_REQUESTS", { message: "ขอรหัสบ่อยเกินไปสำหรับวันนี้ ลองใหม่พรุ่งนี้ หรือเข้าสู่ระบบด้วยวิธีอื่น" });
          try {
            await sendCodeEmail({ to: email, code: otp, kind: type, minutes: CODE_MINUTES });
          } catch (e) {
            console.error("[auth] could not send the code email:", e instanceof Error ? e.message : e);
            throw new APIError("SERVICE_UNAVAILABLE", { message: "ส่งอีเมลไม่สำเร็จ ลองใหม่อีกครั้ง หรือเข้าสู่ระบบด้วย Google" });
          }
        },
      }),
    ],

    databaseHooks: {
      user: {
        create: {
          // signing up with an emailed code sends no name: start from the address, editable in the account page
          before: async (user) => ({ data: { ...user, name: user.name?.trim() || user.email.split("@")[0].slice(0, 60) } }),
        },
      },
      // encryptOAuthTokens leaves Google's ID token (name, email, picture) in plain text. Nothing
      // here reads it after the sign-in itself, so it is not stored at all.
      account: {
        create: { before: async (account) => ({ data: { ...account, idToken: null } }) },
        update: { before: async (account) => ({ data: { ...account, idToken: null } }) },
      },
      session: { create: { after: forgetOldAddresses } },
    },

    rateLimit: {
      enabled: true,
      // serverless instances share nothing in memory
      storage: "database",
      modelName: "auth_rate_limits",
      fields: { lastRequest: "last_request" },
      window: 60,
      max: 100,
      // reading the session happens on every page load and gives an attacker nothing to guess
      customRules: { "/get-session": false },
    },

    // a failed Google sign-in lands on our own page, not Better Auth's plain one
    onAPIError: { errorURL: "/auth/error" },

    advanced: {
      cookiePrefix: "edity",
      database: {
        // ids in the shape the rest of the database uses (usr_…)
        generateId: ({ model }) => `${PREFIX[model] ?? "id"}_${randomBytes(10).toString("hex")}`,
      },
    },
  });
}

let instance: ReturnType<typeof create> | null = null;
/** created on first use, so a build without the secrets still succeeds */
export const getAuth = () => (instance ??= create());
