import { Frame, MadeWith, SitePage } from "@/app/_site/site";
import { DEFAULT_THEME } from "@/themes/themes";
import { Icon } from "@/app/(team)/weddings/[id]/icons";

/** For a link that was replaced or deleted, or was never right. It must not say which. */
export default function LinkEndedPage() {
  return (
    <SitePage theme={DEFAULT_THEME}>
      <main className="mx-auto flex w-full max-w-120 grow flex-col px-4 pt-10 md:pt-16">
        <Frame theme={DEFAULT_THEME} shape="wideArch" className="px-6 pt-20 pb-12">
          <Icon name="link" className="text-bronze size-8" />
          <h1 className="text-heading mt-6 font-serif text-[28px] leading-9 text-balance">
            This link no longer works
          </h1>
          <p className="text-muted mt-3 text-balance">
            Please ask the family for a new one.
          </p>
        </Frame>
        <MadeWith />
      </main>
    </SitePage>
  );
}
