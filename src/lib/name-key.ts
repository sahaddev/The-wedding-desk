/** Two spellings of a name that differ only in capitals or spaces are the same one. */
export const nameKey = (name: string) =>
  name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
