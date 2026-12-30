import type { ReservationStatus } from "@/generated/prisma/enums";

/** Short names for a request's status, used on every page. */
export const STATUS_LABELS: Record<ReservationStatus, string> = {
  PENDING: "Waiting for approval", CONFIRMED: "Accepted", COMPLETED: "Completed", CANCELLED: "Cancelled",
  DECLINED: "Declined", RELEASED: "Released", EXPIRED: "Expired",
};

/** True once a request has waited so long for an answer that the person should call instead. */
export const callIsDue = (createdAt: Date, minutes: number, now = new Date()) => now.getTime() - createdAt.getTime() >= minutes * 60_000;
