import { post } from "@/lib/api";
import { getDb } from "@/lib/db";
import { effectiveStatus } from "@/lib/reservations";
import { statusSchema } from "@/lib/validation";

/** The latest status of requests whose codes are saved on this device. Never includes patient details. */
export const POST = post("status", 30, statusSchema, async ({ codes }) => {
  const rows = await getDb().reservation.findMany({
    where: { referenceCode: { in: codes } }, orderBy: { createdAt: "desc" },
    select: {
      referenceCode: true, status: true, expiresAt: true, units: true,
      stock: { select: { bloodGroup: true, component: true, bloodBank: { select: { name: true, city: true } } } },
    },
  });
  return {
    requests: rows.map((r) => ({
      code: r.referenceCode, status: effectiveStatus(r), units: r.units, bloodGroup: r.stock.bloodGroup, component: r.stock.component,
      bank: [r.stock.bloodBank.name, r.stock.bloodBank.city].filter(Boolean).join(", "),
    })),
  };
});
