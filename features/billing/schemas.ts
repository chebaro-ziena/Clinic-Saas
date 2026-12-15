import { z } from "zod";
import { PLAN_IDS } from "@/lib/billing/plans";

export const checkoutSchema = z.object({
  plan: z.enum(PLAN_IDS, "Pick a plan."),
  /** Generated once per checkout attempt on the client (rule 5). */
  idempotencyKey: z.uuid(),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;
