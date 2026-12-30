import type { ReactNode } from "react";

/** A form in a card on large screens. On phones it fills the page, without a card. */
export function FormPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-186 px-4 pt-3 pb-4 md:px-8 md:pb-12 lg:py-10 short:py-6">
      <div className="md:bg-card md:border-line md:shadow-soft md:rounded-xl md:border md:p-10 md:short:p-8">
        <h1 className="text-heading mb-6 font-serif text-[32px] leading-10 text-balance wrap-anywhere">
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}
