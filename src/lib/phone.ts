const ONE_NUMBER = "Enter one phone number, such as 98765 43210";
const WRONG_LENGTH =
  "This should have 10 digits. For another country, start with + and its code";
const WRONG_LENGTH_AFTER_0 =
  "This should have 10 digits after the 0. For another country, start with + and its code";

/**
 * Tidies one phone number that someone typed, or says what is wrong with it. Ten digits
 * in India get their usual space, like `98765 43210`. Other numbers keep their own
 * spaces, because area codes differ in length.
 */
export function checkPhone(typed: string): { phone: string } | { problem: string } {
  // Numbers copied from other apps can hold invisible marks for the writing direction.
  const phone = withoutTrunkZero(typed.replace(/\p{Cf}/gu, ""))
    .trim()
    .replace(/[\s\u00A0]+/g, " ")
    .replace(/[‐‑‒–]/g, "-");
  if (!/^\+?[\d ().-]+$/.test(phone)) return { problem: ONE_NUMBER };
  const dialled = toDialled(phone);
  const digits = dialled.replace("+", "");
  if (digits.length < 6 || digits.length > 15) return { problem: ONE_NUMBER };

  // India's code, also when it was typed without the + or as 0091.
  const indian = /^(?:\+|00)?91([1-9]\d{9})$/.exec(dialled)?.[1];
  if (indian) {
    const hasOwnSpaces = phone.startsWith("+91 ") && !/^[6-9]/.test(indian);
    return { phone: hasOwnSpaces ? phone : `+91 ${space(indian)}` };
  }
  if (/^(\+|00)91/.test(dialled)) return { problem: WRONG_LENGTH };

  // An area code and its local number always add up to 10 digits, like a mobile number.
  // Two zeros start an international number, so those are left alone.
  if (/^0(?!0)/.test(dialled) && digits.length !== 11) {
    return { problem: WRONG_LENGTH_AFTER_0 };
  }

  // A mobile number, or a landline whose area code starts the same way, like 80 for
  // Bengaluru. Both have 10 digits. Other first digits can be a shorter local landline.
  if (/^[6-9]/.test(dialled)) {
    return digits.length === 10 ? { phone: space(digits) } : { problem: WRONG_LENGTH };
  }
  return { phone };
}

const space = (tenDigits: string) => `${tenDigits.slice(0, 5)} ${tenDigits.slice(5)}`;

export function readPhone(typed: string): string | null {
  const result = checkPhone(typed);
  return "phone" in result ? result.phone : null;
}

/** `+44 (0)20 …` has a 0 that is only dialled inside that country, without its code. */
const withoutTrunkZero = (phone: string) =>
  phone.replace(/^(\s*(?:\+|00)[^(]*)\(\s*0\s*\)/, "$1 ");

/** The number without spaces and signs, for a link that calls it. */
export const toDialled = (phone: string) =>
  withoutTrunkZero(phone).replace(/[^\d+]/g, "");

/** Finds a number by a part of it, also when it is saved with or without +91 or 0. */
export function phoneMatches(phone: string, typed: string): boolean {
  const digits = toDialled(typed);
  if (!digits) return false;
  const key = phoneKey(phone);
  const spellings = key.startsWith("+")
    ? [`00${key.slice(1)}`]
    : [`+91${key}`, `0091${key}`, `91${key}`, `0${key}`];
  return (
    toDialled(phone).includes(digits) ||
    key.includes(digits) ||
    spellings.some((spelling) => spelling.startsWith(digits))
  );
}

/** The same for every way to write one Indian number: with +91, with 0, or with neither. */
export const phoneKey = (phone: string) =>
  toDialled(readPhone(phone) ?? phone).replace(/^(\+91|0)(?=\d{10}$)/, "");
