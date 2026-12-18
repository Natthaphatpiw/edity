import { Suspense } from "react";
import { connection } from "next/server";

async function Wait() {
  await connection();
  return null;
}

/**
 * Put in a page whose `generateMetadata` asks the API while the page itself is the same for everyone:
 * it draws nothing and tells Next that this page is answered per request on purpose.
 */
export const PerRequest = () => (
  <Suspense fallback={null}>
    <Wait />
  </Suspense>
);
