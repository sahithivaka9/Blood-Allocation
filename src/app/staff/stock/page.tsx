import type { Metadata } from "next";
import { StockForm } from "@/components/StaffForms";
import { StaffNav } from "@/components/StaffNav";
import { requireStaff } from "@/lib/auth";
import { BLOOD_GROUPS, COMPONENT_LABELS, COMPONENTS } from "@/lib/compatibility";
import { getDb } from "@/lib/db";
import { activeWhere } from "@/lib/reservations";

export const metadata: Metadata = { title: "Stock", robots: { index: false } };

export default async function StockPage() {
  const staff = await requireStaff();
  const rows = await getDb().stock.findMany({
    where: { bloodBankId: staff.bloodBankId },
    include: { reservations: { where: activeWhere(new Date()), select: { units: true } } },
  });
  return (
    <>
      <StaffNav bank={`${staff.bloodBank.name}, ${staff.bloodBank.city}`} />
      <h1>Stock</h1>
      <p className="muted">Enter all units you physically have, including reserved ones. If your blood bank sends a newer report to e-RaktKosh, that replaces the numbers here.</p>
      {COMPONENTS.map((component) => (
        <section key={component} className="card">
          <h2>{COMPONENT_LABELS[component]}</h2>
          {BLOOD_GROUPS.map((bloodGroup) => {
            const row = rows.find((s) => s.component === component && s.bloodGroup === bloodGroup);
            return <StockForm key={bloodGroup} component={component} bloodGroup={bloodGroup} units={row?.unitsOnHand ?? 0}
              held={row?.reservations.reduce((sum, r) => sum + r.units, 0) ?? 0} />;
          })}
        </section>
      ))}
    </>
  );
}
