import Image from "next/image";
import Link from "next/link";
import { EventPreview } from "./_home/event-preview";
import { Features } from "./_home/features";
import { GuestLists } from "./_home/guest-lists";
import { HowItWorks } from "./_home/how-it-works";
import { Planning } from "./_home/planning";
import { Themes } from "./_home/themes";
import { ButtonLink } from "./_home/ui";
import logo from "./icon.png";

const sections = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#themes", label: "Themes" },
];

const displayClass =
  "font-serif text-4xl leading-[44px] tracking-[-0.015em] text-balance md:text-[52px] md:leading-[60px] lg:text-[60px] lg:leading-[68px] lg:tracking-[-0.02em]";

export default function HomePage() {
  return (
    <>
      <header className="bg-page sticky top-0 z-50">
        <nav
          aria-label="Main"
          className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3 md:py-4"
        >
          <Link href="/" className="flex items-center gap-3">
            <Image src={logo} alt="" className="size-10" priority />
            <span className="text-heading text-lg font-semibold whitespace-nowrap md:text-xl">
              The Wedding Desk
            </span>
          </Link>
          <div className="text-muted hidden items-center gap-10 text-[15px] font-semibold lg:flex">
            {sections.map(({ href, label }) => (
              <a key={href} href={href} className="hover:text-heading transition-colors">
                {label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-6">
            <Link
              href="/login"
              prefetch={false}
              className="text-muted hover:text-heading py-3 text-[15px] font-semibold whitespace-nowrap transition-colors"
            >
              Log in
            </Link>
            {/* On phones the same button sits just below, in the hero. */}
            <div className="hidden md:block">
              <ButtonLink href="/signup" look="compact">
                Create your wedding
              </ButtonLink>
            </div>
          </div>
        </nav>
      </header>

      <main className="selection:bg-mint-light selection:text-heading">
        <section className="overflow-hidden pt-10 pb-20 md:pt-20 md:pb-30">
          <div className="mx-auto max-w-280 px-6 text-center">
            <h1 className={`${displayClass} text-heading mx-auto max-w-4xl`}>
              You two enjoy the wedding. <br className="hidden md:inline" />
              We&apos;ll keep it all together.
            </h1>
            <p className="text-muted mx-auto mt-6 max-w-2xl text-lg leading-7">
              Your events, families, tasks and spending, looked after from the first plan
              to the last dance.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:gap-4 md:mt-10">
              <ButtonLink href="/signup" look="primary">
                Create your wedding
              </ButtonLink>
              <ButtonLink href="#how-it-works" look="outline">
                See how it works
              </ButtonLink>
            </div>
            <div className="relative mt-20">
              <div
                aria-hidden
                className="bg-section border-line/40 absolute -top-12 left-1/2 h-155 w-4/5 max-w-135 -translate-x-1/2 rounded-t-full border"
              />
              <EventPreview />
            </div>
          </div>
        </section>

        <GuestLists />
        <Features />
        <HowItWorks />
        <Planning />
        <Themes />

        <section className="bg-main px-6 py-20 text-center md:py-30">
          <h2 className={`${displayClass} text-page`}>Start planning, you two.</h2>
          <div className="mt-8 md:mt-10">
            <ButtonLink href="/signup" look="gold">
              Create your wedding
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="bg-section">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-8 md:flex-row">
          <div className="flex items-center gap-4">
            <Image src={logo} alt="" className="size-8" />
            <p className="text-muted text-sm leading-[22px]">
              © 2026 The Wedding Desk. All rights reserved.
            </p>
          </div>
          <nav
            aria-label="Footer"
            className="text-muted flex flex-wrap items-center justify-center gap-x-6 text-[13px] font-medium"
          >
            {sections.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                className="hover:text-heading py-3 transition-colors"
              >
                {label}
              </a>
            ))}
            <Link
              href="/login"
              prefetch={false}
              className="text-heading py-3 transition-opacity hover:opacity-80"
            >
              Log in
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
