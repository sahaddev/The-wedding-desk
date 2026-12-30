import type { Metadata } from "next";
import Image from "next/image";
import { cardClass } from "@/app/_home/ui";
import logo from "@/app/icon.png";
import { requireUser } from "@/modules/auth/current-user";
import { LogOutButton } from "./log-out-button";

export const metadata: Metadata = {
  title: "Your weddings | The Wedding Desk",
  robots: { index: false },
};

export default async function WeddingsPage() {
  const user = await requireUser();
  return (
    <>
      <header className="bg-section">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3 md:py-4">
          <div className="flex items-center gap-3">
            <Image src={logo} alt="" className="size-10" priority />
            <span className="text-heading text-lg font-semibold md:text-xl">
              The Wedding Desk
            </span>
          </div>
          <LogOutButton />
        </div>
      </header>
      <main className="mx-auto max-w-280 px-6 py-12 md:py-20">
        <h1 className="text-heading font-serif text-[32px] leading-10 text-balance wrap-anywhere md:text-[44px] md:leading-[52px]">
          Welcome, {user.name}
        </h1>
        <p className="text-muted mt-3 wrap-anywhere">
          You&apos;re logged in as {user.email}.
        </p>
        <div className={`${cardClass} mt-10 p-6 md:p-8`}>
          <h2 className="text-heading text-lg font-semibold">Your weddings</h2>
          <p className="text-muted mt-2">
            Wedding planning isn&apos;t open yet. Your weddings will appear here.
          </p>
        </div>
      </main>
    </>
  );
}
