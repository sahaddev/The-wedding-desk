import type { ReactNode } from "react";
import { MadeWith } from "@/app/_site/site";
import { cardClass } from "@/app/_home/ui";
import { Icon, type IconName } from "@/app/(team)/weddings/[id]/icons";

export function UploadShell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-120 flex-col px-4 pt-8 md:pt-14">
      {children}
      <MadeWith />
    </main>
  );
}

/** Whose album it is, above everything but the first screen. */
export const AlbumTitle = ({
  couple,
  eventName,
}: {
  couple: string;
  eventName: string;
}) => (
  <header className="text-center">
    <h1 className="text-heading font-serif text-[32px] leading-10 text-balance wrap-anywhere">
      {couple}
    </h1>
    <p className="text-bronze mt-1 font-medium wrap-anywhere">{eventName}</p>
  </header>
);

export function Message({
  icon,
  title,
  children,
}: {
  icon: IconName;
  title: string;
  children?: ReactNode;
}) {
  return (
    <section
      role="status"
      className={`${cardClass} my-10 flex flex-col items-center px-6 py-10 text-center`}
    >
      <span className="border-line bg-section text-bronze flex h-20 w-16 items-center justify-center rounded-t-full border">
        <Icon name={icon} className="size-7" />
      </span>
      <h2 className="text-heading mt-6 font-serif text-2xl leading-8 text-balance">
        {title}
      </h2>
      {children && <p className="text-muted mt-2 text-balance">{children}</p>}
    </section>
  );
}
