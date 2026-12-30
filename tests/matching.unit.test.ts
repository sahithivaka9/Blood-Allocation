import { describe, expect, it } from "vitest";
import { BLOOD_GROUPS, donorGroups, redCellsCompatible } from "@/lib/compatibility";
import { boundingBox, distanceKm } from "@/lib/geo";
import { type Candidate, rankCandidates } from "@/lib/matching";
import { callIsDue } from "@/lib/status";

describe("blood compatibility", () => {
  // Written out by hand, so it checks the code rather than repeating it.
  const RED_CELLS: Record<string, string[]> = {
    "O-": ["O-"], "O+": ["O-", "O+"], "A-": ["O-", "A-"], "A+": ["O-", "O+", "A-", "A+"],
    "B-": ["O-", "B-"], "B+": ["O-", "O+", "B-", "B+"], "AB-": ["O-", "A-", "B-", "AB-"], "AB+": [...BLOOD_GROUPS],
  };
  it("matches the red cell chart for all 64 donor and patient pairs", () => {
    for (const patient of BLOOD_GROUPS) for (const donor of BLOOD_GROUPS) {
      expect(redCellsCompatible(donor, patient), `${donor} to ${patient}`).toBe(RED_CELLS[patient].includes(donor));
    }
  });
  it("uses red cell rules for red cells and whole blood, exact group first", () => {
    for (const component of ["RED_CELLS", "WHOLE_BLOOD"] as const) for (const patient of BLOOD_GROUPS) {
      const groups = donorGroups(patient, component);
      expect(groups[0]).toBe(patient);
      expect([...groups].sort()).toEqual([...RED_CELLS[patient]].sort());
    }
  });
  it("offers only the exact group for platelets, plasma and cryoprecipitate", () => {
    for (const patient of BLOOD_GROUPS) {
      expect(donorGroups(patient, "PLATELETS")).toEqual([patient]);
      expect(donorGroups(patient, "PLASMA")).toEqual([patient]);
      expect(donorGroups(patient, "SINGLE_DONOR_PLATELETS")).toEqual([patient]);
      expect(donorGroups(patient, "CRYOPRECIPITATE")).toEqual([patient]);
    }
  });
});

describe("distance", () => {
  const delhi = { latitude: 28.6139, longitude: 77.209 };
  const mumbai = { latitude: 19.076, longitude: 72.8777 };
  const bank = (bankId: number, latitude: number, bloodGroup: Candidate["bloodGroup"], available = 5): Candidate => ({
    bankId, latitude, longitude: 77.209, bloodGroup, available, stockId: bankId * 10 + BLOOD_GROUPS.indexOf(bloodGroup),
    name: `Bank ${bankId}`, address: "", city: "", state: "", pincode: null, phone: "", helpline: null, openingHours: null, approximate: false, category: null, reportedAt: "2026-01-01", accepts: true,
  });
  it("measures Delhi to Mumbai as about 1,150 km", () => {
    expect(distanceKm(delhi, mumbai)).toBeGreaterThan(1140);
    expect(distanceKm(delhi, mumbai)).toBeLessThan(1165);
    expect(distanceKm(delhi, delhi)).toBe(0);
  });
  it("sorts nearest first, with exact matches separate from compatible ones", () => {
    const rows = [bank(1, 28.9, "A+"), bank(2, 28.62, "O+"), bank(3, 28.7, "A+"), bank(4, 28.615, "O-"), bank(3, 28.7, "O+")];
    const { exact, compatible } = rankCandidates(rows, delhi, donorGroups("A+", "RED_CELLS"), 2, null);
    expect(exact.map((b) => b.bankId)).toEqual([3, 1]);
    expect(compatible.map((b) => b.bankId)).toEqual([4, 2]);
    expect(exact[0].options.map((o) => o.bloodGroup)).toEqual(["A+"]);
  });
  it("drops banks outside the circle or without enough units", () => {
    const rows = [bank(1, 28.62, "A+", 1), bank(2, 30, "A+"), bank(3, 28.63, "A+")];
    expect(rankCandidates(rows, delhi, ["A+"], 2, 25).exact.map((b) => b.bankId)).toEqual([3]);
  });
  it("uses a box that contains the whole circle", () => {
    const box = boundingBox(delhi, 100);
    expect(distanceKm(delhi, { ...delhi, latitude: box.maxLat })).toBeGreaterThanOrEqual(100);
    expect(distanceKm(delhi, { ...delhi, longitude: box.maxLng })).toBeGreaterThanOrEqual(100);
  });
});

describe("calling as the fallback", () => {
  it("is suggested only after the waiting time has passed", () => {
    const sent = new Date("2026-12-30T10:00:00Z");
    expect(callIsDue(sent, 5, new Date("2026-12-30T10:04:59Z"))).toBe(false);
    expect(callIsDue(sent, 5, new Date("2026-12-30T10:05:00Z"))).toBe(true);
  });
});
