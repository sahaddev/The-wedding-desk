import { ErrorBanner } from "@/app/(auth)/form-parts";
import type { Merge } from "./merge";

/** Says what someone else changed while this person was filling in the same form. */
export function MergeBanner<Details>({
  merge: { changes, latest, typed },
  subject,
  labels,
  spellOut,
}: {
  merge: Merge<Details>;
  subject: "wedding" | "event" | "task" | "expense" | "vendor" | "family" | "website";
  labels: Record<keyof Details, string>;
  /** What someone did to a detail, like "entered 5:30 PM" or "cleared it". */
  spellOut: (name: keyof Details, details: Details) => string;
}) {
  return (
    <ErrorBanner>
      Someone else changed this {subject} while you were editing, so your changes
      aren&apos;t saved yet. What you typed is still here.
      {changes.map(({ name, clashes }) => (
        <span key={String(name)} className="mt-1 block wrap-anywhere">
          <strong className="font-semibold">{labels[name]}:</strong> they{" "}
          {spellOut(name, latest)}
          {clashes && `, and you ${spellOut(name, typed)}`}.
        </span>
      ))}
      <span className="mt-1 block">Check the details above, then save again.</span>
    </ErrorBanner>
  );
}
