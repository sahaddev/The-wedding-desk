/** The first letter of a name, in a small circle. Green for the team, gold for others. */
export function Initial({ name, isTeam }: { name: string; isTeam: boolean }) {
  return (
    <span
      aria-hidden
      className={`text-heading flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold uppercase max-md:size-5 max-md:text-[11px] ${isTeam ? "bg-mint-light" : "bg-gold-light"}`}
    >
      {[...name.trim()][0]}
    </span>
  );
}
