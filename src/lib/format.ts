const india = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
export const formatIndia = (date: Date) => `${india.format(date)} IST`;
