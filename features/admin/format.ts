import type { BillingAccess } from "@/lib/billing/access";

export type AccessBadge = {
  label: string;
  variant: "default" | "secondary" | "destructive" | "outline";
};

/** How a clinic's billing state reads in the admin lists. */
export const accessBadge = (access: BillingAccess): AccessBadge => {
  switch (access.state) {
    case "trial":
      return {
        label: `Trial · ${access.daysLeft}d left`,
        variant: "secondary",
      };
    case "subscribed":
      return {
        label:
          access.status === "TRIALING"
            ? `${access.plan.name} · trialing`
            : access.plan.name,
        variant: "default",
      };
    case "past_due":
      return {
        label: `${access.plan.name} · past due`,
        variant: "destructive",
      };
    case "inactive":
      return {
        label: access.reason === "trial_ended" ? "Trial ended" : "Canceled",
        variant: "outline",
      };
    default: {
      const unreachable: never = access;
      return unreachable;
    }
  }
};
