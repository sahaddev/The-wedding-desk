import { Frame, MadeWith, SitePage } from "@/app/_site/site";
import { Icon } from "@/app/(team)/weddings/[id]/icons";
import { DEFAULT_THEME } from "@/themes/themes";

/** For an address that nobody has, or a website that isn't published. It doesn't say which. */
export default function NoWebsitePage() {
  return (
    <SitePage theme={DEFAULT_THEME}>
      <main className="mx-auto flex w-full max-w-120 grow flex-col px-4 pt-10 @2xl:pt-16">
        <Frame theme={DEFAULT_THEME} shape="wideArch" className="px-6 pt-20 pb-12">
          <Icon name="website" className="text-bronze size-8" />
          <h1 className="text-heading mt-6 font-serif text-[28px] leading-9 text-balance">
            This website isn’t open
          </h1>
          <p className="text-muted mt-3 text-balance">
            Please check the link, or ask the couple for it.
          </p>
        </Frame>
        <MadeWith />
      </main>
    </SitePage>
  );
}
