import Image from "next/image";
import { Arch } from "@/app/_home/ui";
import logo from "@/app/icon.png";

/** The green part of each step: a slim header on phones, a tall panel on computers. */
export function StepArt({ line, step }: { line: string; step: number }) {
  return (
    <section className="bg-main relative overflow-hidden lg:col-span-5">
      <div className="lg:hidden">
        <div
          aria-hidden
          className="border-gold/25 absolute -top-10 -right-10 h-60 w-40 rounded-t-full border"
        />
        <div
          aria-hidden
          className="border-gold/15 absolute -top-6 -right-6 h-56 w-32 rounded-t-full border"
        />
        <div className="relative mx-auto max-w-120 px-6 pt-7 pb-6">
          <div className="flex items-center gap-3">
            <Image src={logo} alt="" className="size-9" priority />
            <span className="text-card text-lg font-semibold">The Wedding Desk</span>
          </div>
          <p className="text-page mt-4 font-serif text-2xl leading-8">{line}</p>
        </div>
      </div>

      <div className="hidden h-full lg:block">
        {step === 0 ? <Arches line={line} /> : <Frame line={line} />}
      </div>
    </section>
  );
}

function Arches({ line }: { line: string }) {
  return (
    <div className="flex h-full flex-col p-12 short:p-10">
      <div aria-hidden className="flex flex-1 items-center justify-center">
        <div className="border-gold/50 relative flex h-80 w-64 items-end justify-center rounded-t-full border short:h-72">
          <div className="bg-gold/20 border-gold/30 flex h-56 w-40 items-end justify-center rounded-t-full border">
            <Arch className="bg-bronze/40 border-gold/40 h-36 w-24 border" />
          </div>
          <Arch className="bg-gold/80 absolute bottom-0 -left-6 h-28 w-16" />
          <Arch className="bg-bronze absolute -right-4 bottom-0 h-20 w-12" />
        </div>
      </div>
      <p className="text-page pt-6 font-serif text-2xl leading-8">{line}</p>
    </div>
  );
}

function Frame({ line }: { line: string }) {
  return (
    <div className="flex h-full items-center justify-center p-10">
      <div className="border-gold/40 h-105 max-h-full w-64 rounded-t-full border p-2.5">
        <div className="border-gold/20 flex h-full items-center justify-center rounded-t-full border px-4">
          <p className="text-page text-center font-serif text-[26px] leading-9">{line}</p>
        </div>
      </div>
    </div>
  );
}
