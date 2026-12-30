/**
 * What to look at after a save: `date` when the wedding day moved, `end` when that save
 * cleared the Wedding event's end time. The next page's address carries them.
 */
export type Check = "date" | "end";

export function withChecks(path: string, checks: Record<Check, boolean>): string {
  const wanted = Object.entries(checks).flatMap(([name, isWanted]) =>
    isWanted ? [name] : [],
  );
  return wanted.length > 0 ? `${path}?check=${wanted.join(",")}` : path;
}

export const readChecks = (value: string | string[] | undefined): Check[] =>
  (["date", "end"] as const).filter((name) =>
    String(value ?? "")
      .split(",")
      .includes(name),
  );
