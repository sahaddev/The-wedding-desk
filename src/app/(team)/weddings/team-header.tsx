import Image from "next/image";
import Link from "next/link";
import logo from "@/app/icon.png";
import { LogOutButton } from "./log-out-button";

export function TeamHeader() {
  return (
    <header className="bg-section">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3 md:py-4">
        <Link href="/weddings" prefetch={false} className="flex items-center gap-3">
          <Image src={logo} alt="" className="size-10" priority />
          <span className="text-heading text-lg font-semibold md:text-xl">
            The Wedding Desk
          </span>
        </Link>
        <LogOutButton />
      </div>
    </header>
  );
}
