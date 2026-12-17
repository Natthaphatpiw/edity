import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { getAuth } from "./auth";
import { authMethods } from "./auth-methods";

// The provider still sees the registered Web redirect URI. The session minted on
// *that* callback goes only to the app holding the verifier, never into a URL.
const proof = /^[\w-]{43}$/;
const marker = "/api/auth/phone/return/";
const noStore = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const hash = (s: string) => createHash("sha256").update(s).digest("base64url");
const keyFor = (code: string, challenge: string) => "phone:" + hash(code + "." + challenge);
const fail = (status = 400) => Response.json({ message: "การเข้าสู่ระบบหมดอายุ กรุณาลองอีกครั้ง" }, { status, headers: noStore });
const supported = (provider: string) => !!process.env.BETTER_AUTH_SECRET && (
  provider === "google" ? authMethods().google :
    provider === "apple" && !!(process.env.APPLE_BUNDLE_ID?.trim() && process.env.APPLE_SERVICE_ID?.trim() && process.env.APPLE_CLIENT_SECRET?.trim())
);
const signature = (key: string, provider: string, state: string, challenge: string) =>
  createHmac("sha256", key).update(["edity-phone", provider, state, challenge].join(".")).digest("base64url");
const browser = (h: Headers) => h.has("origin") || h.has("cookie") || h.has("sec-fetch-site");

export async function phoneLogin(request: Request): Promise<Response | null> {
  const { pathname, searchParams: p } = new URL(request.url);
  if (!pathname.startsWith("/api/auth/phone/")) return null;
  if (request.method === "GET" && pathname === "/api/auth/phone/providers")
    return Response.json({ google: supported("google"), apple: supported("apple") }, { headers: noStore });
  if (!supported("google") && !supported("apple")) return fail(503);
  const auth = getAuth();
  const context = await auth.$context;
  if (request.method === "GET" && ["/api/auth/phone/google", "/api/auth/phone/apple"].includes(pathname)) {
    const provider = pathname.split("/").at(-1)!;
    if (!supported(provider)) return fail(503);
    const state = p.get("state") ?? "", challenge = p.get("challenge") ?? "";
    if (!proof.test(state) || !proof.test(challenge)) return fail();
    const origin = new URL(context.baseURL).origin;
    const callbackURL = marker + state + "/" + challenge + "/" + signature(context.secret, provider, state, challenge);
    const redirect = await auth.handler(new Request(origin + "/api/auth/sign-in/social", {
      method: "POST", headers: { "Content-Type": "application/json", origin },
      body: JSON.stringify({ provider, disableRedirect: true, callbackURL, errorCallbackURL: callbackURL + "/cancel" }),
    }));
    if (!redirect.ok) return fail(redirect.status);
    const next = (await redirect.json()).url;
    if (!next || new URL(next).origin !== (provider === "apple" ? "https://appleid.apple.com" : "https://accounts.google.com")) return fail();
    const headers = new Headers({ ...noStore, location: next });
    for (const cookie of redirect.headers.getSetCookie()) headers.append("set-cookie", cookie);
    return new Response(null, { status: 302, headers });
  }
  if (request.method !== "POST" || pathname !== "/api/auth/phone/exchange" || browser(request.headers)
      || !request.headers.get("content-type")?.startsWith("application/json")) return fail();
  const data = await request.json().catch(() => null);
  if (typeof data?.code !== "string" || !proof.test(data.code) || typeof data.verifier !== "string" || !proof.test(data.verifier)) return fail();
  // A wrong proof cannot consume another client's grant. Consumption is atomic.
  const grant = await context.internalAdapter.consumeVerificationValue(keyFor(data.code, hash(data.verifier)));
  if (!grant || grant.expiresAt.getTime() <= Date.now()) return fail(401);
  const signed = await symmetricDecrypt({ key: context.secret, data: grant.value });
  const session = await auth.api.getSession({ headers: new Headers({ authorization: "Bearer " + signed }) });
  if (!session) return fail(401);
  return Response.json({ token: session.session.token }, { headers: { ...noStore, "set-auth-token": signed } });
}

export async function phoneCallback(request: Request, result: Response) {
  const provider = new URL(request.url).pathname.match(/^\/api\/auth\/callback\/(google|apple)$/)?.[1];
  if (!provider || result.status !== 302) return result;
  const location = result.headers.get("location");
  if (!location) return result;
  const path = new URL(location, "https://localhost").pathname;
  if (!path.startsWith(marker)) return result;
  const parts = path.slice(marker.length).split("/");
  const [state, challenge, tag] = parts;
  if (!proof.test(state ?? "") || !proof.test(challenge ?? "")) return fail();
  const context = await getAuth().$context;
  if (!proof.test(tag ?? "") || !timingSafeEqual(Buffer.from(tag), Buffer.from(signature(context.secret, provider, state, challenge)))) return fail();
  const prefix = context.authCookies.sessionToken.name + "=";
  const fresh = result.headers.getSetCookie().find(c => c.startsWith(prefix))?.slice(prefix.length).split(";")[0];
  const back = new URL("edity://oauth/" + provider);
  back.searchParams.set("state", state);
  if (parts.length === 3 && fresh && supported(provider)) {
    const code = randomBytes(32).toString("base64url");
    const value = await symmetricEncrypt({ key: context.secret, data: decodeURIComponent(fresh) });
    const issued = await context.internalAdapter.createVerificationValue({
      identifier: keyFor(code, challenge), value, expiresAt: new Date(Date.now() + 60_000),
    });
    if (!issued) return fail(503);
    back.searchParams.set("code", code);
  } else back.searchParams.set("cancel", "1");
  // Do not install the mobile session in the user's browser or overwrite its session.
  const headers = new Headers({ ...noStore, location: back.toString() });
  for (const cookie of result.headers.getSetCookie()) {
    if (!cookie.startsWith(prefix) && /;\s*Max-Age=0(?:;|$)/i.test(cookie)) headers.append("set-cookie", cookie);
  }
  return new Response(null, { status: 302, headers });
}
