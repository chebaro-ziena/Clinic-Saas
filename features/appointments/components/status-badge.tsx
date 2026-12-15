import { Badge } from "@/components/ui/badge";
import type { AppointmentStatus } from "@/lib/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { STATUS_LABELS } from "../status";

const VARIANTS = {
  PENDING: "secondary",
  CONFIRMED: "default",
  COMPLETED: "outline",
  NO_SHOW: "destructive",
  CANCELLED: "outline",
} as const satisfies Record<AppointmentStatus, string>;

export const StatusBadge = ({ status }: { status: AppointmentStatus }) => (
  <Badge
    variant={VARIANTS[status]}
    className={cn(
      status === "CANCELLED" && "text-muted-foreground line-through",
    )}
  >
    {STATUS_LABELS[status]}
  </Badge>
);
