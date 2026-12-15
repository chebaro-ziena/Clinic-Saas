import { z } from "zod";
import { ASSIGNABLE_ROLES } from "@/lib/auth/permissions";
import { MembershipRole } from "@/lib/generated/prisma/enums";

export const inviteSchema = z.object({
  email: z.email("Enter a valid email.").trim().toLowerCase().max(254),
  role: z.enum(ASSIGNABLE_ROLES, "Pick a role."),
});
export type InviteInput = z.infer<typeof inviteSchema>;

export const roleChangeSchema = z.object({
  membershipId: z.cuid(),
  role: z.enum(MembershipRole),
});

/** Invite tokens are 32 random bytes, base64url (43 chars). */
export const inviteTokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, "Invalid invitation link.");
