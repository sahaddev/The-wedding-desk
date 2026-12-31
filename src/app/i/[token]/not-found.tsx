import { Icon } from "@/app/(team)/weddings/[id]/icons";
import { ArchFrame, MadeWith } from "./parts";

/** For a link that was replaced or deleted, or was never right. It must not say which. */
export default function LinkEndedPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-120 flex-col px-4 pt-10 text-center md:pt-16">
      <ArchFrame>
        <Icon name="link" className="text-bronze size-8" />
        <h1 className="text-heading mt-6 font-serif text-[28px] leading-9 text-balance">
          This link no longer works
        </h1>
        <p className="text-muted mt-3 text-balance">
          Please ask the family for a new one.
        </p>
      </ArchFrame>
      <MadeWith />
    </main>
  );
}
