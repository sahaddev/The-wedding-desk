import { SectionHeading, cardClass } from "./ui";

const tasks = [
  { name: "Confirm Udaipur venue", due: "Done", done: true },
  { name: "Finalise Sangeet playlist", due: "12 Oct", done: false },
  { name: "Send Reception invitations", due: "18 Oct", done: false },
];

const expenses = [
  { name: "Venue deposit", date: "14 Sep 2027", amount: "₹2,50,000" },
  { name: "Decor & lighting", date: "28 Sep 2027", amount: "₹1,40,000" },
  { name: "Photography", date: "02 Oct 2027", amount: "₹90,000" },
];

const rowClass =
  "border-line/50 flex items-center justify-between gap-4 border-b last:border-b-0";

export function Planning() {
  return (
    <section className="py-20 md:py-30">
      <div className="mx-auto max-w-280 px-6">
        <div className="mx-auto max-w-2xl text-center">
          <SectionHeading>Know what&apos;s done and what&apos;s next.</SectionHeading>
          <p className="text-muted mt-4 text-lg leading-7">
            See your countdown, tasks, vendors and spending together. Only you two and the
            admins you choose can see expenses.
          </p>
        </div>
        <div className="mx-auto mt-10 max-w-4xl md:mt-16">
          <div className={`${cardClass} p-5 md:w-4/5 md:p-10`}>
            <h3 className="text-heading mb-3 text-xl font-semibold md:mb-6">Tasks</h3>
            <ul className="md:space-y-4">
              {tasks.map(({ name, due, done }) => (
                <li key={name} className={`${rowClass} py-3`}>
                  <span className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className={`flex size-5 shrink-0 items-center justify-center rounded text-xs ${
                        done ? "bg-main text-card" : "border-line border"
                      }`}
                    >
                      {done && "✓"}
                    </span>
                    <span className={done ? "text-muted line-through" : "text-heading"}>
                      {name}
                    </span>
                  </span>
                  <span
                    className={`text-[13px] font-medium whitespace-nowrap ${done ? "text-muted" : "text-bronze"}`}
                  >
                    {due}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {/* On desktop this card overlaps only the empty bottom padding of the tasks card. */}
          <div
            className={`${cardClass} relative mt-4 p-5 md:-mt-8 md:ml-auto md:w-96 md:p-8`}
          >
            <h3 className="text-heading mb-3 text-xl font-semibold md:mb-5">Expenses</h3>
            <ul className="md:space-y-4">
              {expenses.map(({ name, date, amount }) => (
                <li key={name} className={`${rowClass} py-2`}>
                  <div>
                    <p className="text-heading">{name}</p>
                    <p className="text-muted text-sm leading-[22px]">{date}</p>
                  </div>
                  <span className="text-heading text-[15px] font-semibold">{amount}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
