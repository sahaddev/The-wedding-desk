import Link from "next/link";
import type { ReactNode } from "react";

export const cardClass = "bg-card border-line shadow-soft rounded-xl border";

export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-heading font-serif text-[30px] leading-[38px] tracking-[-0.01em] text-balance md:text-4xl md:leading-[44px] lg:text-[44px] lg:leading-[52px] lg:tracking-[-0.015em]">
      {children}
    </h2>
  );
}

/** The round-topped arch that repeats through the design. */
export function Arch({ className }: { className: string }) {
  return <span aria-hidden className={`block rounded-t-full ${className}`} />;
}

const linkStyles = {
  primary: "bg-main text-card hover:bg-heading px-7 py-3.5",
  compact: "bg-main text-card hover:bg-heading px-6 py-3",
  outline: "bg-card border-line text-heading hover:border-heading border px-7 py-3.5",
  gold: "bg-gold text-main hover:bg-gold-light px-8 py-4",
};

export function ButtonLink({
  href,
  look,
  children,
}: {
  href: string;
  look: keyof typeof linkStyles;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className={`inline-block rounded-xl text-center text-[15px] leading-5 font-semibold tracking-[0.01em] transition active:scale-[0.98] ${linkStyles[look]}`}
    >
      {children}
    </Link>
  );
}
