"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/auth-provider";
import { Toaster } from "@/components/shadcn/sonner";
import { authClient } from "@/lib/auth-client";
import { blockedPlugin } from "@/lib/auth/blocked-plugin";
import { emailOtpPlugin } from "@/lib/auth/email-otp-plugin";
import { thEmailOtp, thTH } from "@/lib/auth/thai";
import { getQueryClient } from "@/lib/query-client";

/**
 * What the sign-in and account-settings screens (Better Auth UI) need around them. Only those
 * pages mount it, so the rest of the site does not load the form and query libraries.
 *
 * The options mirror src/lib/auth.ts: turning a flow on here without the server side leaves
 * people waiting for a code that never comes.
 */
export function AuthUi({ children, google, redirectTo = "/account" }: { children: ReactNode; google: boolean; redirectTo?: string }) {
  const router = useRouter();
  return (
    <QueryClientProvider client={getQueryClient()}>
      <AuthProvider
        authClient={authClient}
        locale={thTH}
        redirectTo={redirectTo}
        basePaths={{ auth: "/auth", settings: "/account/settings" }}
        socialProviders={google ? ["google"] : []}
        emailAndPassword={{ enabled: true, requireEmailVerification: true, forgotPassword: true, minPasswordLength: 8, maxPasswordLength: 128 }}
        // no picture upload yet: without a file store the picture would be kept inside the users row
        avatar={{ enabled: false }}
        navigate={({ to, replace }) => (replace ? router.replace(to) : router.push(to))}
        Link={Link}
        plugins={[
          emailOtpPlugin({
            // a typed code everywhere a link would be: sign in, verify, reset, change email
            signIn: true,
            emailVerification: true,
            passwordReset: true,
            changeEmail: true,
            // an email that has no account yet gets one (lowest barrier; the address is proven by the code)
            disableSignUp: false,
            otpLength: 6,
            localization: thEmailOtp,
          }),
          blockedPlugin(),
        ]}
      >
        {children}
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}
