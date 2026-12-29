import type { ReservationStatus } from "@/generated/prisma/enums";
import { COMPONENT_LABELS, type ComponentType } from "./compatibility";
import type { Db } from "./db";
import { emailEnabled, sendEmail, siteUrl } from "./email";
import { formatIndia } from "./format";
import { effectiveStatus } from "./reservations";

type Update = {
  status: ReservationStatus; referenceCode: string; units: number; bloodGroup: string; component: ComponentType;
  bankName: string; bankPhone: string; expiresAt: Date;
};

/** Leaves out the patient's name and phone: email is not private enough for them. */
export function updateMessage(u: Update, site: string): { subject: string; text: string } {
  const [title, detail] = {
    PENDING: ["Units reserved", `Held until ${formatIndia(u.expiresAt)}. Call the blood bank now so they can confirm.`],
    CONFIRMED: ["Confirmed by the blood bank", "The blood bank is holding your units. Call them before you travel."],
    COMPLETED: ["Request completed", "The blood bank has marked this request as completed."],
    CANCELLED: ["Reservation cancelled", "The units are back in stock. If you did not cancel, call the blood bank."],
    RELEASED: ["Released by the blood bank", "Your units are no longer held. Call the blood bank, or search again."],
    EXPIRED: ["Reservation expired", "The blood bank did not confirm in time, so your units are no longer held. Search again if you still need blood."],
  }[u.status];
  return {
    subject: `${title} (${u.referenceCode})`,
    text: [
      title, detail, "",
      `Reference code: ${u.referenceCode}`,
      `Reserved: ${u.units} unit${u.units === 1 ? "" : "s"} of ${u.bloodGroup} ${COMPONENT_LABELS[u.component].toLowerCase()}`,
      `Blood bank: ${u.bankName}, phone ${u.bankPhone}`, "",
      `See the latest status: ${site}/r/${u.referenceCode}`, "",
      "This is a demo website with sample stock. Always call the blood bank to confirm. In an emergency, contact your hospital or call 112.",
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
      status: effectiveStatus(r), referenceCode: r.referenceCode, units: r.units, expiresAt: r.expiresAt,
      bloodGroup: r.stock.bloodGroup, component: r.stock.component, bankName: r.stock.bloodBank.name, bankPhone: r.stock.bloodBank.phone,
    }, siteUrl());
    await send(r.request.user.email, subject, text);
    return true;
  } catch (e) {
    console.error("notification failed:", e instanceof Error ? e.name : "unknown error");
    return false;
  }
}
