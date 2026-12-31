import type { ReactNode } from "react";

/** The tall arch with two fine gold lines, around the family's invitation. */
export function ArchFrame({ children }: { children: ReactNode }) {
  return (
    <div className="border-bronze/60 bg-card shadow-soft rounded-t-[240px] rounded-b-xl border p-2 md:rounded-t-[360px]">
      <div className="border-bronze/35 flex flex-col items-center rounded-t-[232px] rounded-b-lg border px-6 pt-20 pb-12 text-center md:rounded-t-[352px] md:px-16 md:pt-28 md:pb-16">
        {children}
      </div>
    </div>
  );
}

export function MadeWith() {
  return (
    <footer className="text-muted mt-auto pt-12 pb-8 text-center text-sm">
      Made with The Wedding Desk
    </footer>
  );
}
