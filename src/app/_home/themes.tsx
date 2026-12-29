import { Arch, SectionHeading } from "./ui";

const frame =
  "border shadow-soft flex h-64 flex-col rounded-xl p-4 md:h-80 md:p-5 lg:p-6";
const names = "font-serif text-xl leading-7 lg:text-2xl lg:leading-8";

export function Themes() {
  return (
    <section id="themes" className="bg-section scroll-mt-16 py-20 md:py-30">
      <div className="mx-auto max-w-280 px-6 text-center">
        <div className="mx-auto max-w-2xl">
          <SectionHeading>A website as personal as your wedding.</SectionHeading>
          <p className="text-muted mt-4 text-lg leading-7">
            Choose from four designs that match your invitation.
          </p>
        </div>
        <div className="mt-10 grid grid-cols-2 gap-4 md:mt-14 md:grid-cols-4 lg:gap-6">
          <div className={`${frame} bg-card border-line justify-between`}>
            <Arch className="border-main mx-auto h-16 w-12 border" />
            <div>
              <p className={`${names} text-heading`}>Ananya &amp; Kabir</p>
              <p className="text-muted mt-1 text-sm">Udaipur</p>
            </div>
            <div className="bg-bronze mx-auto h-px w-12" />
          </div>
          <div className={`${frame} bg-main border-main justify-between text-left`}>
            <Arch className="bg-gold h-12 w-8" />
            <div>
              <p className={`${names} text-page`}>Meera &amp; Dev</p>
              <p className="text-mint mt-1 text-sm">Jaipur • 2027</p>
            </div>
            <div className="bg-page/20 h-1 w-full rounded" />
          </div>
          <div className={`${frame} bg-page border-line items-center justify-center`}>
            <div className="bg-section border-line flex h-36 w-24 items-center justify-center rounded-t-full border p-2">
              <p className={`${names} text-heading`}>Riya &amp; Arjun</p>
            </div>
            <p className="text-bronze mt-4 text-sm">Mumbai</p>
          </div>
          <div className={`${frame} bg-card border-line justify-between`}>
            <p className="text-bronze text-[13px] font-medium">Save the date</p>
            <p className="text-heading font-serif text-2xl md:text-[28px] md:leading-9 lg:text-[32px] lg:leading-10">
              Tara &amp; Vikram
            </p>
            <Arch className="bg-section border-line h-12 w-full border-t" />
          </div>
        </div>
      </div>
    </section>
  );
}
