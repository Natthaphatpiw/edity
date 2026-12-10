import { Suspense } from "react";
import { authMethods } from "@/lib/auth-methods";
import { AuthScreen } from "./AuthScreen";
import { SettingsScreen } from "./SettingsScreen";

/**
 * One small page file per screen (src/app/(site)/auth/<path>, …/account/settings/<path>) instead
 * of a [path] segment: each is prerendered with its own title, and nothing depends on the URL
 * at render time. The paths are Better Auth UI's view paths (see src/lib/auth/paths.ts).
 */
export function AuthPage({ path }: { path: string }) {
  const { google } = authMethods();
  return (
    // the screen reads ?redirectTo=, which is only known per request
    <Suspense>
      <AuthScreen path={path} google={google} />
    </Suspense>
  );
}

export function SettingsPage({ path }: { path: string }) {
  const { google } = authMethods();
  return <SettingsScreen path={path} google={google} />;
}
