"use client";

import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** talks to /api/auth on this origin (src/lib/auth.ts) */
export const authClient = createAuthClient({ plugins: [emailOTPClient()] });
