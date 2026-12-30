import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Arch } from "../_home/ui";
import logo from "../icon.png";

/** The two-part layout that login and sign-up share. */
export function AccountPage({
  welcome,
  welcomeText,
  title,
  subtitle,
  children,
}: {
  welcome: string;
  welcomeText: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main className="selection:bg-mint-light selection:text-heading bg-chip flex min-h-dvh p-4 sm:p-6 lg:p-10 short:p-5">
      <div className="bg-page shadow-soft grid w-full grid-rows-[auto_1fr] overflow-hidden rounded-2xl lg:grid-cols-2 lg:grid-rows-1">
        <section className="bg-main flex flex-col justify-between px-6 py-8 lg:p-16 short:p-10">
          {/* Left out on phones, so the form stays near the top. */}
          <div aria-hidden className="hidden flex-1 items-center justify-center lg:flex">
            <div className="border-gold/50 flex h-72 w-64 items-end justify-center rounded-t-full border">
              <div className="border-gold/30 flex h-full w-48 items-end justify-center gap-3 rounded-t-full border px-4">
                <Arch className="bg-bronze/70 h-36 w-12" />
                <Arch className="bg-gold/85 h-48 w-14" />
                <Arch className="bg-bronze/55 h-28 w-12" />
              </div>
            </div>
          </div>
          <div className="mx-auto w-full max-w-105 lg:mx-0 lg:max-w-lg lg:pt-8">
            <h1 className="text-page font-serif text-[28px] leading-9 tracking-[-0.01em] text-balance lg:text-[44px] lg:leading-[52px] lg:tracking-[-0.015em]">
              {welcome}
            </h1>
            <p className="text-gold-light/90 mt-2 wrap-anywhere lg:mt-4 lg:text-lg lg:leading-7">
              {welcomeText}
            </p>
          </div>
        </section>

        <section className="flex flex-col px-4 py-8 sm:px-6 lg:px-12 lg:py-10 short:py-5">
          <header className="flex justify-center lg:justify-start">
            <Link href="/" className="flex items-center gap-3">
              <Image src={logo} alt="" className="size-10" priority />
              <span className="text-heading text-lg font-semibold md:text-xl">
                The Wedding Desk
              </span>
            </Link>
          </header>
          <div className="mx-auto my-auto w-full max-w-105 py-8 short:pt-3 short:pb-0">
            <div className="bg-card border-line/60 shadow-soft rounded-lg border p-6 sm:p-8 short:px-8 short:py-5">
              <h2 className="text-heading font-serif text-[32px] leading-10 text-balance wrap-anywhere short:text-[28px] short:leading-9">
                {title}
              </h2>
              <p className="text-muted mt-1.5 mb-7 short:mt-0.5 short:mb-4">{subtitle}</p>
              {children}
            </div>
            <p className="text-muted mt-6 px-2 text-center text-sm leading-[22px] short:mt-3 short:text-[13px] short:leading-5">
              Invited as a guest? Open the private link your family received. You
              don&apos;t need an account.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
