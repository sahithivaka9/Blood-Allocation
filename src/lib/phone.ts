/** First dialable number in free text such as "0863 2220035 (Ext No: 280)", or null. */
export function firstPhone(text: string): string | null {
  const main = text.replace(/\(?\s*(?:ext|\d+\s*lines).*$/i, "");
  for (const part of main.split(/[,;/&.]|\bor\b/i)) {
    let digits = part.replace(/\D/g, "");
    // "1204735555-1302" is a number plus an extension or range.
    const base = part.replace(/-\s*\d{1,4}\s*$/, "").replace(/\D/g, "");
    if (base.length >= 10) digits = base;
    // Two numbers with only a space between them: keep the first.
    if (digits.length > 13) digits = digits.slice(0, digits.startsWith("0") ? 11 : 10);
    if (digits.length >= 8) return digits;
  }
  return null;
}

/** Normalises an Indian mobile number to 10 digits, or returns null. */
export function indianMobile(text: string): string | null {
  if (!/^[+\d\s()-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}
