const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  trailingZeroDisplay: "stripIfInteger",
});

/** 150000 paise becomes `₹1,500`. */
export function formatPaise(paise: number): string {
  return rupees.format(paise / 100);
}

const amounts = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  trailingZeroDisplay: "stripIfInteger",
});

/** ₹100 crore, the most that one payment can be. It stops a few extra zeros. */
export const MOST_PAISE = 100_00_00_000 * 100;

export const TOO_MUCH = `Enter ${formatPaise(MOST_PAISE)} or less`;

/** 6000000 paise becomes `60,000`, for a field that has its own ₹. */
export const paiseToText = (paise: number) => amounts.format(paise / 100);

/**
 * Reads an amount in rupees that someone typed, such as `1,25,000`, `₹60000`, `60000/-`
 * or `99.50`, and gives it in paise. Anything unclear is `null`, such as `1,25`, which may be half
 * typed.
 */
export function readRupees(typed: string): number | null {
  const amount = typed
    .replace(/^\s*(₹|rs\.?)/i, "")
    .replace(/\s/g, "")
    .replace(/\/[-–]$/, "");
  const match = /^(\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.(\d{1,2}))?$/.exec(amount);
  if (!match) return null;
  return Number(match[1]!.replaceAll(",", "") + (match[2] ?? "").padEnd(2, "0"));
}
