/** Fixed choices, because the person who made the request sees them and typed notes could reveal patient details. */
export const DECLINE_REASONS = [
  "The blood bank says these units are not available",
  "The blood bank could not be reached",
  "The blood bank only supplies its own hospital",
  "The request details could not be verified",
  "This looks like a duplicate request",
] as const;
