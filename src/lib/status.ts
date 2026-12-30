import type { ReservationStatus } from "@/generated/prisma/enums";

/** Short names for a request's status, used on every page. */
export const STATUS_LABELS: Record<ReservationStatus, string> = {
  PENDING: "Waiting for approval", CONFIRMED: "Accepted", COMPLETED: "Completed", CANCELLED: "Cancelled",
  DECLINED: "Declined", RELEASED: "Released", EXPIRED: "Expired",
};
