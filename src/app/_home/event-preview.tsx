"use client";

import { useState, type KeyboardEvent } from "react";

const events = [
  {
    name: "Haldi",
    schedule: [
      ["10:00 AM", "Guests arrive"],
      ["10:45 AM", "Haldi ceremony"],
      ["12:30 PM", "Lunch"],
    ],
  },
  {
    name: "Mehndi",
    schedule: [
      ["2:00 PM", "Guests arrive"],
      ["3:00 PM", "Mehndi & music"],
      ["5:30 PM", "High tea"],
    ],
  },
  {
    name: "Sangeet",
    schedule: [
      ["6:00 PM", "Guests arrive"],
      ["7:00 PM", "Family dances"],
      ["9:00 PM", "Dinner"],
    ],
  },
  {
    name: "Wedding",
    schedule: [
      ["4:00 PM", "Baraat arrives"],
      ["5:30 PM", "Pheras"],
      ["8:00 PM", "Wedding feast"],
    ],
  },
  {
    name: "Reception",
    schedule: [
      ["7:30 PM", "Guests arrive"],
      ["8:30 PM", "Couple entrance"],
      ["9:30 PM", "Dinner"],
    ],
  },
];

const totals = [
  ["46 days to go", "Until the first celebration"],
  ["320 families invited", "Across five celebrations"],
  ["₹4,80,000 total spent", "Tracked with your families"],
];

const replies = [
  { family: "Nair family", answer: "coming, 4 people", coming: true },
  { family: "Sharma family", answer: "coming, 6 people", coming: true },
  { family: "Fernandes family", answer: "not coming", coming: false },
];

const rowClass =
  "border-line/40 flex items-center justify-between gap-4 border-b py-3 last:border-b-0";

/** The sample dashboard in the hero. All names and figures are made up. */
export function EventPreview() {
  const [selected, setSelected] = useState(2);
  const event = events[selected]!;

  function moveWithArrows(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const next = (selected + step + events.length) % events.length;
    setSelected(next);
    e.currentTarget.querySelectorAll("button")[next]?.focus();
  }

  return (
    <div className="bg-card border-line shadow-soft relative overflow-hidden rounded-xl border text-left">
      <div className="border-line/60 flex flex-col justify-between gap-4 border-b px-5 pt-6 pb-5 md:px-8 md:pt-8 md:pb-6 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-heading font-serif text-2xl">Ananya &amp; Kabir</h2>
          <p className="text-muted mt-0.5 text-sm leading-[22px]">
            Udaipur • November 2027
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Sample wedding events"
          onKeyDown={moveWithArrows}
          className="-mx-2 flex flex-wrap items-center gap-1 md:mx-0 md:gap-2"
        >
          {events.map(({ name }, index) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`event-tab-${index}`}
              aria-selected={index === selected}
              aria-controls="event-schedule"
              tabIndex={index === selected ? 0 : -1}
              onClick={() => setSelected(index)}
              className={`min-h-11 cursor-pointer rounded-lg px-3 text-[13px] font-medium tracking-[0.01em] transition-colors md:min-h-9 md:px-4 ${
                index === selected ? "bg-main text-card" : "text-muted hover:text-heading"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-section/50 border-line/60 grid gap-3 border-b p-5 md:grid-cols-3 md:gap-6 md:p-8">
        {totals.map(([figure, label]) => (
          <div
            key={figure}
            className="bg-card border-line/70 rounded-xl border p-5 lg:p-6"
          >
            <p className="text-heading font-serif text-2xl tracking-[-0.01em] lg:text-[32px] lg:leading-10">
              {figure}
            </p>
            <p className="text-muted mt-1 text-sm leading-[22px]">{label}</p>
          </div>
        ))}
      </div>

      <div className="divide-line/60 grid divide-y md:grid-cols-2 md:divide-x md:divide-y-0">
        <div
          id="event-schedule"
          role="tabpanel"
          aria-labelledby={`event-tab-${selected}`}
          className="p-5 md:p-8"
        >
          <h3 className="text-heading mb-3 text-lg font-semibold md:mb-6">
            {event.name} schedule
          </h3>
          <ul className="md:space-y-4">
            {event.schedule.map(([time, label]) => (
              <li key={time} className={rowClass}>
                <span className="text-bronze text-[15px] font-semibold">{time}</span>
                <span className="text-body">{label}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="p-5 md:p-8">
          <h3 className="text-heading mb-3 text-lg font-semibold md:mb-6">
            Family replies
          </h3>
          <ul className="md:space-y-4">
            {replies.map(({ family, answer, coming }) => (
              <li key={family} className={rowClass}>
                <span className="text-body">{family}</span>
                <span
                  className={`rounded-full border px-3 py-1 text-[13px] font-medium whitespace-nowrap ${
                    coming
                      ? "text-heading bg-section border-line"
                      : "text-muted bg-chip border-transparent"
                  }`}
                >
                  {answer}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
