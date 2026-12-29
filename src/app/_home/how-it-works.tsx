import { Arch, SectionHeading } from "./ui";

const steps = [
  {
    title: "Create your wedding.",
    text: "Add your names, date and city, and bring in the family members who'll help.",
  },
  {
    title: "Add your celebrations.",
    text: "Give each event its own time, place and schedule.",
  },
  {
    title: "Invite each family.",
    text: "Choose their events, send the invitation and see who's coming.",
  },
  {
    title: "Share the day.",
    text: "Go live for those far away, and collect everyone's photos by QR code.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="bg-section scroll-mt-16 py-20 md:py-30">
      <div className="mx-auto max-w-280 px-6">
        <div className="mx-auto max-w-2xl text-center">
          <SectionHeading>From yes to the big day, in four steps.</SectionHeading>
        </div>
        <div className="relative mt-12 md:mt-20">
          {/* The line joins the arches: down the side on phones, across on desktop. */}
          <div
            aria-hidden
            className="bg-line absolute top-3 bottom-3 left-2 w-px md:right-0 md:bottom-auto md:left-0 md:h-px md:w-auto"
          />
          <ol className="relative grid gap-10 md:grid-cols-4">
            {steps.map(({ title, text }, index) => (
              <li key={title} className="flex gap-6 md:block">
                <Arch
                  className={`h-6 w-4 shrink-0 md:mb-6 ${index % 2 ? "bg-bronze" : "bg-main"}`}
                />
                <div>
                  <p
                    aria-hidden
                    className="text-bronze/50 mb-2 font-serif text-[30px] leading-6 md:text-[44px] md:leading-[52px]"
                  >
                    {index + 1}
                  </p>
                  <h3 className="text-heading text-lg leading-[26px] font-semibold">
                    {title}
                  </h3>
                  <p className="text-muted mt-2 text-sm leading-[22px]">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
