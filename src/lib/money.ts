const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  trailingZeroDisplay: "stripIfInteger",
});

/** 150000 paise becomes `₹1,500`. */
export function formatPaise(paise: number): string {
  return rupees.format(paise / 100);
}
