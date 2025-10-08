export type Country = {
  code: string;
  name: string;
  dial: string; // without +
  flag: string;
  example: string;
};

export const countries: Country[] = [
  { code: "JO", name: "Jordan", dial: "962", flag: "🇯🇴", example: "7XXXXXXXX" },
  { code: "SA", name: "Saudi", dial: "966", flag: "🇸🇦", example: "5XXXXXXXX" },
  { code: "AE", name: "UAE", dial: "971", flag: "🇦🇪", example: "5XXXXXXXX" },
  { code: "EG", name: "Egypt", dial: "20", flag: "🇪🇬", example: "1XXXXXXXXX" },
  { code: "IQ", name: "Iraq", dial: "964", flag: "🇮🇶", example: "7XXXXXXXX" },
  { code: "KW", name: "Kuwait", dial: "965", flag: "🇰🇼", example: "5XXXXXXX" },
  { code: "QA", name: "Qatar", dial: "974", flag: "🇶🇦", example: "3XXXXXXX" },
  { code: "OM", name: "Oman", dial: "968", flag: "🇴🇲", example: "9XXXXXXX" },
  { code: "BH", name: "Bahrain", dial: "973", flag: "🇧🇭", example: "3XXXXXXX" },
  { code: "LB", name: "Lebanon", dial: "961", flag: "🇱🇧", example: "7XXXXXXX" },
  { code: "PS", name: "Palestine", dial: "970", flag: "🇵🇸", example: "5XXXXXXXX" },
  { code: "US", name: "USA", dial: "1", flag: "🇺🇸", example: "2015550123" },
];

export const byCode = (code: string) => countries.find((c) => c.code === code);

export function sanitizeDigits(value: string): string {
  return (value || "").replace(/\D/g, "");
}

export function removeLeadingZeros(national: string): string {
  return (national || "").replace(/^0+/, "");
}

export function buildE164(countryCode: string, nationalNumber: string): string {
  const c = byCode(countryCode);
  const dial = c?.dial || "";
  const cleaned = removeLeadingZeros(sanitizeDigits(nationalNumber));
  return dial ? `+${dial}${cleaned}` : "";
}

// Normalize full international input: remove leading + or 00, and non-digits
export function normalizeInternational(input: string): string {
  let s = (input || "").trim();
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("00")) s = s.slice(2);
  return sanitizeDigits(s);
}

export function detectCountry(digits: string): Country | undefined {
  const ds = sanitizeDigits(digits);
  return countries
    .slice()
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => ds.startsWith(c.dial));
}

export function splitFullNumber(full: string): {
  countryCode?: string;
  nationalNumber: string;
  e164: string;
} {
  const digits = normalizeInternational(full);
  if (!digits) return { countryCode: undefined, nationalNumber: "", e164: "" };
  const match = detectCountry(digits);
  if (!match) return { countryCode: undefined, nationalNumber: digits, e164: "" };
  const national = digits.slice(match.dial.length);
  const e164 = `+${match.dial}${removeLeadingZeros(national)}`;
  return { countryCode: match.code, nationalNumber: national, e164 };
}

export function isPhoneValid(nationalNumber: string, minLen = 6): boolean {
  return sanitizeDigits(nationalNumber).length >= minLen;
}
