"use client";

/** The employer's plan as the API reports it, and the panel shown where a plan limit stops them. */
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { EmployerPlanId, EmployerPlanInfo, PaymentKind } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";

/** GET /v1/employer/plan */
export interface EmployerPlanState {
  plan: EmployerPlanId;
  until?: string;
  plans: Record<EmployerPlanId, EmployerPlanInfo>;
  /** AI Match runs this calendar month */
  matchesThisMonth: number;
  /** work paid for in the last 30 days, baht */
  monthlySpendThb: number;
  /** what the lower fee of Employer Pro would have saved on that */
  proSavingsThb: number;
}

export const PLAN_KIND: Record<Exclude<EmployerPlanId, "free">, PaymentKind> = { pro: "employer_pro", agency: "agency_plan" };

export function useEmployerPlan() {
  const userId = useSession((s) => s.user?.id);
  return useApi<EmployerPlanState>(userId ? "/v1/employer/plan" : null, [userId]);
}

/**
 * What the server said when a plan limit was reached, and the one plan that lifts it.
 * `onUpgraded` runs once the payment is confirmed.
 */
export function PlanLimit({ message, onUpgraded }: { message: string; onUpgraded?: () => void }) {
  const { data, reload } = useEmployerPlan();
  const openCheckout = useCheckout((s) => s.openCheckout);
  const nextId = data?.plan === "free" ? "pro" : data?.plan === "pro" ? "agency" : null;
  const next = nextId ? data?.plans[nextId] : undefined;

  return (
    <div role="alert" className="rounded-[16px] border border-line bg-n-50 px-4 py-4 sm:px-5">
      <p className="text-[15px] font-semibold leading-snug">{message}</p>
      {next && nextId && (
        <>
          <p className="mt-1 max-w-[62ch] text-[14px] text-ink-2">
            {next.name} <span className="tnum">{baht(next.priceThb)}</span> ต่อ 30 วัน: {next.features.join(" · ")}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              className="h-10 px-4"
              onClick={() =>
                openCheckout({
                  kind: PLAN_KIND[nextId],
                  onSuccess: () => {
                    reload();
                    onUpgraded?.();
                  },
                })
              }
            >
              อัปเกรดเป็น {next.name}
            </Button>
            <ButtonLink href="/employer/plan" variant="quiet" size="sm" className="h-10">
              เทียบแพ็กเกจ
            </ButtonLink>
          </div>
        </>
      )}
    </div>
  );
}
