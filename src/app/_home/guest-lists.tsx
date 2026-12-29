import { Arch, SectionHeading, cardClass } from "./ui";

const events = ["Haldi", "Mehndi", "Sangeet", "Wedding", "Reception"];

const families = [
  { name: "Nair family", invited: events, colour: "bg-main" },
  { name: "Sharma family", invited: events.slice(1), colour: "bg-bronze" },
  { name: "Fernandes family", invited: ["Reception"], colour: "bg-main" },
];

function InvitedMark({ invited, colour }: { invited: boolean; colour: string }) {
  return (
    <>
      <Arch className={`mx-auto h-6 w-4 ${invited ? colour : "border-line border"}`} />
      <span className="sr-only">{invited ? "Invited" : "Not invited"}</span>
    </>
  );
}

export function GuestLists() {
  return (
    <section className="bg-section py-20 md:py-30">
      <div className="mx-auto max-w-280 px-6 text-center">
        <div className="mx-auto max-w-2xl">
          <SectionHeading>Every celebration has its own guest list.</SectionHeading>
          <p className="text-muted mt-4 text-lg leading-7">
            Invite one family to everything and another only to the Reception. Each family
            sees just the events you choose.
          </p>
        </div>

        {/* Phones: one block per family, so all five events fit without scrolling. */}
        <ul className={`${cardClass} divide-line/50 mt-10 divide-y text-left md:hidden`}>
          {families.map(({ name, invited, colour }) => (
            <li key={name} className="px-2 py-5">
              <p className="text-heading px-3 font-semibold">{name}</p>
              <ul className="mt-4 grid grid-cols-5">
                {events.map((event) => (
                  <li key={event} className="text-center">
                    <InvitedMark invited={invited.includes(event)} colour={colour} />
                    <span className="text-muted mt-2 block text-[11px] tracking-tight min-[360px]:text-xs">
                      {event}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>

        <div className={`${cardClass} mt-14 hidden overflow-hidden md:block`}>
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-line/70 border-b">
                <th scope="col" className="text-heading px-8 py-6 text-lg font-semibold">
                  Family
                </th>
                {events.map((event) => (
                  <th
                    key={event}
                    scope="col"
                    className="text-muted px-4 py-6 text-center text-[15px] font-semibold"
                  >
                    {event}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-line/50 divide-y">
              {families.map(({ name, invited, colour }) => (
                <tr key={name}>
                  <th scope="row" className="text-heading px-8 py-6 font-normal">
                    {name}
                  </th>
                  {events.map((event) => (
                    <td key={event} className="px-4 py-6">
                      <InvitedMark invited={invited.includes(event)} colour={colour} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
