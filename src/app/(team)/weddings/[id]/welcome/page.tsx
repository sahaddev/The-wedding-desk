import type { Metadata } from "next";
import Image from "next/image";
import { ButtonLink } from "@/app/_home/ui";
import logo from "@/app/icon.png";
import { countdown, formatDay } from "@/lib/dates";
import { loadWedding } from "../load-wedding";

export const metadata: Metadata = {
  title: "Your wedding is ready | The Wedding Desk",
  robots: { index: false },
};

export default async function WelcomePage({
  params,
}: PageProps<"/weddings/[id]/welcome">) {
  const wedding = await loadWedding(params);
  const { id, brideName, groomName, weddingDate, city } = wedding;
  const daysToGo = weddingDate && countdown(weddingDate, wedding.timeZone);
  const names = `${brideName} & ${groomName}`;
  return (
    <main className="bg-page flex min-h-dvh lg:items-center lg:justify-center lg:p-10 short:p-5">
      <div className="lg:bg-card lg:border-line/60 lg:shadow-soft mx-auto flex w-full max-w-120 flex-col items-center px-6 pt-12 pb-10 text-center lg:max-w-135 lg:rounded-xl lg:border lg:px-14 lg:py-12 short:py-7">
        <Image src={logo} alt="" className="size-12" priority />
        <p className="text-heading mt-3 text-lg font-semibold">The Wedding Desk</p>

        <div className="my-auto w-full py-8 short:py-5">
          <div className="border-gold/70 bg-card lg:bg-page/50 shadow-soft w-full rounded-t-[13.5rem] rounded-b-xl border p-2.5 lg:shadow-none">
            <div className="border-gold/35 flex flex-col items-center rounded-t-[13rem] rounded-b-lg border px-6 pt-16 pb-9 lg:px-8 short:pt-14 short:pb-7">
              <Crest />
              <h1
                className={`text-heading mt-6 font-serif text-balance wrap-anywhere short:mt-4 ${names.length > 24 ? "text-[26px] leading-9" : "text-[34px] leading-11 lg:text-[40px] lg:leading-12"}`}
              >
                {names}
              </h1>
              <p className="text-muted mt-3 text-balance wrap-anywhere lg:text-lg">
                {weddingDate ? `${city}, ${formatDay(weddingDate)}` : city}
              </p>
              {daysToGo && (
                <p className="bg-section border-gold/50 text-bronze mt-7 rounded-full border px-6 py-3 font-serif text-2xl leading-8 short:mt-5">
                  {daysToGo}
                </p>
              )}
              {!weddingDate && (
                <p className="text-muted mt-7 max-w-64 text-balance short:mt-5">
                  Add your date any time to start the countdown
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex w-full flex-col lg:w-auto">
          <ButtonLink href={`/weddings/${id}`} look="primary">
            Open our wedding
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}

function Crest() {
  return (
    <span aria-hidden className="flex items-center gap-2">
      <span className="bg-gold h-px w-6" />
      <span className="bg-bronze size-1.5 rounded-full" />
      <span className="bg-gold h-px w-6" />
    </span>
  );
}
