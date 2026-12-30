export const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const COMPONENTS = ["WHOLE_BLOOD", "RED_CELLS", "PLATELETS", "SINGLE_DONOR_PLATELETS", "PLASMA", "CRYOPRECIPITATE"] as const;
export type ComponentType = (typeof COMPONENTS)[number];

export const COMPONENT_LABELS: Record<ComponentType, string> = {
  WHOLE_BLOOD: "Whole blood",
  RED_CELLS: "Red cells",
  PLATELETS: "Platelets",
  SINGLE_DONOR_PLATELETS: "Single donor platelets",
  PLASMA: "Fresh frozen plasma",
  CRYOPRECIPITATE: "Cryoprecipitate",
};

/** Red cells: the donor must not carry an antigen (A, B, RhD) the patient lacks. */
export function redCellsCompatible(donor: BloodGroup, patient: BloodGroup): boolean {
  return (["A", "B", "+"] as const).every((antigen) => !donor.includes(antigen) || patient.includes(antigen));
}

/**
 * Donor groups to offer, exact match first. Red cell rules are used only for
 * red cells and whole blood; other components get the exact group only.
 * O- comes last because it is scarce and needed by patients of unknown group.
 */
export function donorGroups(patient: BloodGroup, component: ComponentType): BloodGroup[] {
  if (component !== "RED_CELLS" && component !== "WHOLE_BLOOD") return [patient];
  const others = BLOOD_GROUPS.filter((g) => g !== patient && redCellsCompatible(g, patient));
  return [patient, ...others.filter((g) => g !== "O-"), ...others.filter((g) => g === "O-")];
}
