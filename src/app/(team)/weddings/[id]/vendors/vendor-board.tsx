"use client";

import Link from "next/link";
import { useState } from "react";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import { cardClass } from "@/app/_home/ui";
import { type CategoryChoices, listCategories } from "@/lib/categories";
import { nameKey } from "@/lib/name-key";
import { toDialled } from "@/lib/phone";
import type { Vendor } from "@/modules/vendors/types";
import { addButtonClass, EmptyList } from "../empty-list";
import { Icon } from "../icons";
import { useRecordPanel } from "../use-record-panel";
import { VendorPanel } from "./vendor-panel";

type Props = { weddingId: string; vendors: Vendor[]; choices: CategoryChoices };

/** The vendors as cards, with the panel that adds or edits one. */
export function VendorBoard({ weddingId, vendors, choices }: Props) {
  const [chosen, setChosen] = useState("");
  const [news, setNews] = useState("");
  const page = `/weddings/${weddingId}/vendors`;
  const panel = useRecordPanel(page, "vendor", vendors);

  // Only the categories that lead somewhere, in the order of the form's list.
  const usedKeys = new Set(vendors.map(({ category }) => nameKey(category)));
  const used = listCategories(vendors.map(({ category }) => category)).filter(
    (category) => usedKeys.has(nameKey(category)),
  );
  // The last vendor of the chosen category can go. Everyone shows again then.
  const filter = usedKeys.has(chosen) ? chosen : "";
  const shown = vendors.filter(({ category }) => !filter || nameKey(category) === filter);
  const isEmpty = vendors.length === 0;

  const addButton = (
    <Link {...panel.linkTo("new")} className={addButtonClass}>
      <Icon name="add" className="size-4.5" />
      Add vendor
    </Link>
  );

  return (
    <>
      <div className="flex items-start justify-between gap-5">
        <div>
          <h1 className="text-heading font-serif text-[32px] leading-10 lg:text-[44px] lg:leading-[52px]">
            Vendors
          </h1>
          <p className="text-muted mt-1">
            The people you&apos;ve chosen for the wedding.
          </p>
        </div>
        {!isEmpty && <div className="max-md:hidden">{addButton}</div>}
      </div>
      <p role="status" className="sr-only">
        {news}
      </p>

      {panel.isMissing && (
        <div className="mt-5 -mb-2">
          <SaveErrorBanner
            error={{
              code: "NOT_FOUND",
              message: "We couldn’t find that vendor. It may have been deleted.",
            }}
          />
        </div>
      )}

      {isEmpty ? (
        <EmptyList
          icon="vendors"
          title="No vendors yet"
          text="Save the people you’ve chosen, so everyone can call them."
        >
          {addButton}
        </EmptyList>
      ) : (
        <>
          <div
            role="group"
            aria-label="Show vendors by category"
            className="mt-5 flex gap-2 py-1 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none] md:flex-wrap lg:mt-7"
          >
            {["", ...used].map((category) => {
              const isChosen = nameKey(category) === filter;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => setChosen(nameKey(category))}
                  className={`focus-visible:outline-main h-11 shrink-0 rounded-full border px-4 text-[15px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-3 ${isChosen ? "bg-main border-main text-card focus-visible:outline-card" : "bg-card border-line text-muted hover:border-main/50"}`}
                >
                  {category || "All"}
                </button>
              );
            })}
          </div>
          <ul className="mt-5 grid gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
            {shown.map((vendor) => (
              <VendorCard
                key={vendor.id}
                vendor={vendor}
                link={panel.linkTo(vendor.id)}
              />
            ))}
          </ul>
          <div className="bg-page sticky bottom-0 z-5 mt-6 py-3 md:hidden">
            {addButton}
          </div>
        </>
      )}

      {panel.isOpen && (
        <VendorPanel
          key={panel.asked}
          weddingId={weddingId}
          saved={panel.record}
          choices={choices}
          page={page}
          onClose={panel.close}
          onDone={(message) => {
            setNews(message);
            // A new vendor must not be hidden by a filter chosen earlier.
            if (!panel.record) setChosen("");
            panel.finish();
          }}
        />
      )}
    </>
  );
}

function VendorCard({
  vendor: { name, category, phone, note },
  link,
}: {
  vendor: Vendor;
  link: ReturnType<ReturnType<typeof useRecordPanel>["linkTo"]>;
}) {
  const call = `tel:${toDialled(phone)}`;
  return (
    <li
      className={`${cardClass} hover:border-heading relative flex flex-col p-5 transition-colors md:p-6`}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-heading min-w-0 font-serif text-xl leading-7 wrap-anywhere md:text-2xl md:leading-8">
          <Link
            {...link}
            className="focus-visible:after:outline-main outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2"
          >
            <span className="sr-only">Edit </span>
            {name}
          </Link>
        </h2>
        <span className="bg-section border-line text-muted max-w-1/2 shrink-0 rounded-full border px-2.5 text-sm leading-6 wrap-anywhere">
          {category}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <a
          href={call}
          className="text-body hover:text-heading relative z-1 -ml-1 flex min-h-11 items-center gap-2 px-1 hover:underline"
        >
          <Icon name="phone" className="text-bronze size-4.5" />
          {phone}
        </a>
        <Icon name="edit" className="text-placeholder size-4.5" />
      </div>
      {note && (
        <p className="bg-section text-muted mt-1 rounded-lg px-3 py-2 text-[15px] leading-6 wrap-anywhere">
          {note}
        </p>
      )}
      <div className="mt-auto pt-4">
        <a
          href={call}
          aria-label={`Call ${name}`}
          className="border-main/40 text-heading hover:border-heading hover:bg-section relative z-1 flex items-center justify-center gap-2 rounded-lg border py-2.5 text-[15px] leading-6 font-semibold transition-colors"
        >
          <Icon name="phone" className="size-4.5" />
          Call
        </a>
      </div>
    </li>
  );
}
