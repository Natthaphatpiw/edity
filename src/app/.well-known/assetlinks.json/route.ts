import { connection } from "next/server";

/**
 * Says that the Android app belongs to this site, so its links open in the app (which links, is in
 * the app's manifest). ANDROID_CERT_SHA256 is the SHA-256 fingerprint of the signing key as Google
 * Play shows it (AA:BB:…); several go with commas between. 404 until it is set.
 */
export async function GET() {
  await connection(); // read the variable when asked, not at build time
  const prints = (process.env.ANDROID_CERT_SHA256 ?? "")
    .split(",")
    .map((x) => x.trim().toUpperCase())
    .filter((x) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x));
  if (!prints.length) return new Response(null, { status: 404 });
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: "com.edity.app", sha256_cert_fingerprints: prints },
    },
  ]);
}
