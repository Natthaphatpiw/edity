import { createAuthPlugin } from "@better-auth-ui/core"

import { BlockedPeople } from "@/components/safety/BlockedPeople"
import { Duo } from "@/components/ui/Duo"

declare module "@better-auth-ui/core/lib/view-paths" {
  /** Adds /account/settings/blocked to the settings paths. */
  interface SettingsViewPaths {
    blocked?: string
  }
}

/** the third tab of the account settings: who I blocked (src/components/safety) */
export const blockedPlugin = createAuthPlugin("blocked", () => ({
  viewPaths: { settings: { blocked: "blocked" } },
  settingsTabs: [
    {
      view: "blocked" as const,
      label: (
        <>
          <Duo name="users" size={18} className="max-sm:hidden" />
          คนที่บล็อก
        </>
      ),
      component: BlockedPeople
    }
  ]
}))
