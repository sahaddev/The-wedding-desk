"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "./icons";

/**
 * A message above the page's content. Without `onClose`, the page's address asked for it,
 * and closing it cleans the address.
 */
export function Notice({
  onClose,
  children,
}: {
  onClose?: () => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <div
      role="status"
      className="bg-gold-light/40 border-gold text-body mb-6 flex items-start gap-2 rounded-xl border py-3 pr-2 pl-4 text-[15px] leading-6 md:pl-5"
    >
      <div className="min-w-0 flex-1 space-y-3 py-1.5">{children}</div>
      <button
        type="button"
        aria-label="Close this message"
        onClick={onClose ?? (() => router.replace(pathname, { scroll: false }))}
        className="text-muted hover:text-heading flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors"
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
