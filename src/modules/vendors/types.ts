/** What the vendor form asks. */
export type VendorDetails = {
  name: string;
  category: string;
  phone: string;
  note: string | null;
};

export type Vendor = VendorDetails & { id: string };
