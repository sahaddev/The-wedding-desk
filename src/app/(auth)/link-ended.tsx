import Link from "next/link";
import type { ReactNode } from "react";

/** Under the title, on the page of an emailed link that is old or was used. */
export function LinkEnded({ children }: { children?: ReactNode }) {
  return (
    <div className="space-y-4">
      {children}
      <p className="text-muted text-center text-sm leading-[22px]">
        Used it already?{" "}
        <Link
          href="/login"
          prefetch={false}
          className="text-main hover:text-heading ml-1 text-[15px] font-semibold hover:underline"
        >
          Log in
        </Link>
      </p>
    </div>
  );
}
