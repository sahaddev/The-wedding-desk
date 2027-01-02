import type { ReactNode } from "react";
import { Arch, cardClass } from "@/app/_home/ui";
import { Icon, type IconName } from "./icons";

/** What a page shows before it has anything to list. */
export function EmptyList({
  icon,
  title,
  text,
  children,
}: {
  icon: IconName;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`${cardClass} mx-auto mt-10 flex max-w-128 flex-col items-center px-6 py-12 text-center`}
    >
      <span className="border-main relative flex h-28 w-21 items-center justify-center rounded-t-full border">
        <Arch className="border-bronze/60 absolute inset-x-2.5 top-2.5 bottom-0 border border-b-0 border-dashed" />
        <Icon name={icon} className="text-main size-8" />
      </span>
      <h2 className="text-heading mt-7 font-serif text-[28px] leading-9">{title}</h2>
      <p className="text-muted mt-1.5 text-balance">{text}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export const addButtonClass =
  "bg-main text-card hover:bg-heading flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[15px] leading-5 font-semibold tracking-[0.01em] transition active:scale-[0.98]";

export const textButtonClass =
  "text-main hover:text-heading decoration-gold px-2 py-2.5 text-[15px] font-semibold underline underline-offset-4";
