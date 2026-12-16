import type { Locale } from "@/lib/i18n/config";
import { messagesFor } from "@/lib/i18n/translate";
import { Badge } from "@/components/ui/badge";
import type { AppointmentStatus } from "@/lib/generated/prisma/enums";
import { cn } from "@/lib/utils";

const VARIANTS = {
  PENDING: "secondary",
  CONFIRMED: "default",
  COMPLETED: "outline",
  NO_SHOW: "destructive",
  CANCELLED: "outline",
} as const satisfies Record<AppointmentStatus, string>;

export const StatusBadge = ({
  status,
  locale = "en",
}: {
  status: AppointmentStatus;
  locale?: Locale;
}) => (
  <Badge
    variant={VARIANTS[status]}
    className={cn(
      status === "CANCELLED" && "text-muted-foreground line-through",
    )}
  >
    {messagesFor(locale).status[status]}
  </Badge>
);
