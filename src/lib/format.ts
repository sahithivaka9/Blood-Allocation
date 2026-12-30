const india = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
export const formatIndia = (date: Date) => `${india.format(date)} IST`;

export const plural = (n: number) => `${n} unit${n === 1 ? "" : "s"}`;
export function ago(date: Date | string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} hour${hours === 1 ? "" : "s"} ago` : `${Math.round(hours / 24)} days ago`;
}
export const isOld = (date: Date | string) => Date.now() - new Date(date).getTime() > 86_400_000;
