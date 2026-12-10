import { QueryClient, environmentManager } from "@tanstack/react-query";

const make = () => new QueryClient({ defaultOptions: { queries: { staleTime: 5000 } } });

let browser: QueryClient | undefined;

/** one client per browser tab; a fresh one per server render (used by the sign-in screens only) */
export function getQueryClient() {
  if (environmentManager.isServer()) return make();
  return (browser ??= make());
}
