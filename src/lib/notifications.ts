import type { ReservationStatus } from "@/generated/prisma/enums";
import { COMPONENT_LABELS, type ComponentType } from "./compatibility";
import type { Db } from "./db";
import { emailEnabled, sendEmail, siteUrl } from "./email";
import { formatIndia } from "./format";
import { effectiveStatus } from "./reservations";

type Update = {
  status: ReservationStatus; referenceCode: string; units: number; bloodGroup: string; component: ComponentType;
  bankName: string; bankPhone: string; expiresAt: Date; declineReason?: string | null;
};

/** Leaves out the patient's name and phone: email is not private enough for them. */
export function updateMessage(u: Update, site: string): { subject: string; text: string } {
  const [title, detail] = {
    PENDING: ["Request sent", `Waiting for approval until ${formatIndia(u.expiresAt)}. If nobody answers, call the blood bank. In an emergency, contact your hospital now as well.`],
    CONFIRMED: ["Request accepted", "Your units are being kept for you. Call the blood bank before you travel."],
    COMPLETED: ["Request completed", "This request has been marked as completed."],
    CANCELLED: ["Request cancelled", "The units are back in stock. If you did not cancel, call the blood bank."],
    DECLINED: ["Request declined", `${u.declineReason ?? "It could not be approved"}. Call the blood bank, or search again.`],
    RELEASED: ["Units released", "Your units are no longer held. Call the blood bank, or search again."],
    EXPIRED: ["Request expired", "Nobody accepted it in time, so your units are no longer held. Search again if you still need blood."],
  }[u.status];
  return {
    subject: `${title} (${u.referenceCode})`,
    text: [
      title, detail, "",
      `Reference code: ${u.referenceCode}`,
      `Requested: ${u.units} unit${u.units === 1 ? "" : "s"} of ${u.bloodGroup} ${COMPONENT_LABELS[u.component].toLowerCase()}`,
      `Blood bank: ${u.bankName}, phone ${u.bankPhone}`, "",
      `See the latest status: ${site}/r/${u.referenceCode}`, "",
      "This is a demo website. Always call the blood bank to confirm. In an emergency, contact your hospital or call 112.",
    ].join("\n"),
  };
}

/** Emails the reservation's current status to its signed-in owner. A failed email never affects the reservation. */
export async function notify(db: Db, reservationId: number, send = sendEmail): Promise<boolean> {
  try {
    const r = await db.reservation.findUnique({
      where: { id: reservationId },
      include: { request: { select: { user: { select: { email: true } } } }, stock: { include: { bloodBank: true } } },
    });
    if (!r?.request.user || (send === sendEmail && !emailEnabled())) return false;
    const { subject, text } = updateMessage({
      status: effectiveStatus(r), referenceCode: r.referenceCode, units: r.units, expiresAt: r.expiresAt, declineReason: r.declineReason,
      bloodGroup: r.stock.bloodGroup, component: r.stock.component, bankName: r.stock.bloodBank.name, bankPhone: r.stock.bloodBank.phone,
    }, siteUrl());
    await send(r.request.user.email, subject, text);
    return true;
  } catch (e) {
    console.error("notification failed:", e instanceof Error ? e.name : "unknown error");
    return false;
  }
}
