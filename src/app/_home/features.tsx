import type { ReactNode } from "react";
import { Arch, SectionHeading, cardClass } from "./ui";

function FeatureText({
  title,
  text,
  points,
}: {
  title: string;
  text: string;
  points: string[];
}) {
  return (
    <div className="md:col-span-5">
      <SectionHeading>{title}</SectionHeading>
      <p className="text-muted mt-4 text-lg leading-7">{text}</p>
      <ul className="mt-6 space-y-3 md:mt-8">
        {points.map((point) => (
          <li key={point} className="text-heading flex items-center gap-3">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="stroke-bronze size-5 shrink-0 fill-none stroke-2"
            >
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            {point}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FeatureRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid items-center gap-10 md:grid-cols-12 md:gap-12">{children}</div>
  );
}

function InvitationPreview() {
  return (
    <div className={`${cardClass} p-4 md:col-span-7 md:p-10`}>
      <div className="border-line/60 bg-section/40 rounded-xl border px-4 py-8 text-center md:p-8">
        <Arch className="border-bronze mx-auto mb-4 h-14 w-10 border-2" />
        <p className="text-heading font-serif text-2xl">Ananya &amp; Kabir</p>
        <p className="text-muted mt-1 text-sm leading-[22px] text-balance">
          Invite the Nair family to celebrate with us
        </p>
        <div className="mx-auto mt-8 max-w-sm space-y-4 text-left">
          {["Sangeet • 22 Nov", "Wedding • 23 Nov"].map((event) => (
            <div
              key={event}
              className="bg-card border-line flex items-center justify-between gap-2 rounded-lg border p-3"
            >
              <span className="text-heading text-[13px] whitespace-nowrap sm:text-sm">
                {event}
              </span>
              <span className="text-main text-xs font-medium whitespace-nowrap sm:text-[13px]">
                Attending (4)
              </span>
            </div>
          ))}
          {/* Part of the picture, not a real button. */}
          <div className="bg-main text-card rounded-lg py-3 text-center text-[15px] leading-5 font-semibold">
            Confirm reply
          </div>
        </div>
      </div>
    </div>
  );
}

function LiveStreamPreview() {
  return (
    <div className="bg-main shadow-soft rounded-xl px-6 py-10 text-center md:order-first md:col-span-7 md:p-16">
      <div className="bg-page/10 text-page mb-8 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-medium md:mb-10">
        <span className="bg-gold size-2 rounded-full" />
        Live
      </div>
      <div
        aria-hidden
        className="bg-gold mx-auto flex size-20 items-center justify-center rounded-full"
      >
        <svg viewBox="0 0 24 24" className="fill-main size-9">
          <path d="M8 5.5v13l10.5-6.5z" />
        </svg>
      </div>
      <p className="text-page mt-8 font-serif text-2xl">
        Ananya &amp; Kabir — Wedding Ceremony
      </p>
      <p className="text-mint mt-1 text-sm leading-[22px]">Streaming live from Udaipur</p>
    </div>
  );
}

const album = [
  "bg-main",
  "bg-bronze",
  "bg-section border-line border",
  "bg-section border-line border",
  "bg-main",
  "bg-bronze",
];

// Decoration only: the pattern is not a code that can be scanned.
const qrDots =
  "M12 2h2v3h-2zM15 5h2v2h-2zM11 7h2v3h-2zM2 12h3v2H2zM7 11h2v3H7zM11 12h4v2h-4zM17 11h3v2h-3zM20 14h2v4h-2zM12 16h2v2h-2zM15 15h2v4h-2zM11 20h3v2h-3zM17 20h5v2h-5zM4 15h2v1H4z";

function PhotosPreview() {
  return (
    <div className={`${cardClass} relative p-4 md:col-span-7 md:p-8`}>
      <div aria-hidden className="grid grid-cols-3 gap-3 md:gap-4">
        {album.map((look, index) => (
          <Arch key={index} className={`h-28 md:h-36 ${look}`} />
        ))}
      </div>
      <div
        className={`${cardClass} relative mx-auto -mt-10 w-48 p-5 text-center md:absolute md:-bottom-6 md:-left-6 md:mt-0 md:w-56 md:p-6`}
      >
        <div className="border-main bg-section mx-auto flex size-24 items-center justify-center rounded-lg border-2">
          <svg aria-hidden viewBox="0 0 24 24" className="fill-main size-14">
            <path
              fillRule="evenodd"
              d="M2 2h8v8H2zm2 2v4h4V4zM14 2h8v8h-8zm2 2v4h4V4zM2 14h8v8H2zm2 2v4h4v-4z"
            />
            <path d="M5 5h2v2H5zM17 5h2v2h-2zM5 17h2v2H5z" />
            <path d={qrDots} />
          </svg>
        </div>
        <p className="text-heading mt-3 text-[13px] font-medium">Scan to share photos</p>
      </div>
    </div>
  );
}

export function Features() {
  return (
    <section id="features" className="scroll-mt-16 py-20 md:py-30">
      <div className="mx-auto max-w-280 space-y-20 px-6 md:space-y-28">
        <FeatureRow>
          <FeatureText
            title="One invitation for each family."
            text="Pick a design, send it by email or share the link, and see who's coming."
            points={["Replies for each event", "Email reminders 2 days before"]}
          />
          <InvitationPreview />
        </FeatureRow>
        <FeatureRow>
          <FeatureText
            title="Far away, but still there."
            text="Share one link, and anyone can watch your wedding live."
            points={["One link for the whole wedding", "No login to watch"]}
          />
          <LiveStreamPreview />
        </FeatureRow>
        <FeatureRow>
          <FeatureText
            title="Every guest's photos, in one place."
            text="Guests scan a QR code and add their photos. You approve what appears."
            points={["An album for each event", "No login to add photos"]}
          />
          <PhotosPreview />
        </FeatureRow>
      </div>
    </section>
  );
}
