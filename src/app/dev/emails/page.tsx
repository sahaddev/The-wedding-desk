import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cardClass } from "@/app/_home/ui";
import { isDevelopment, listKeptEmails } from "@/modules/email/outbox";

export const metadata: Metadata = {
  title: "Emails (development only) | The Wedding Desk",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const DELIVERY = {
  kept: "Only kept here, not sent",
  sent: "Kept here and also sent",
  failed: "Kept here. Sending it failed; the terminal says why",
};

/**
 * Every email of `npm run dev`, with its secret link. It doesn't exist on a built site.
 * Other devices can't open it, because `npm run dev` listens only on this computer. The
 * check of the host stops other websites from reading it through this computer's browser.
 */
export default async function EmailsPage() {
  if (!isDevelopment()) notFound();
  const host = (await headers()).get("host") ?? "";
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) notFound();
  const emails = listKeptEmails();
  return (
    <main className="mx-auto max-w-240 px-4 py-10 md:px-8">
      <h1 className="text-heading font-serif text-[32px] leading-10">
        Emails on this computer
      </h1>
      <p className="text-muted mt-2 max-w-2xl">
        This page is for testing and exists only during development. Emails stay here
        until the app restarts.
      </p>
      {emails.length === 0 && (
        <p className="text-body mt-8 font-semibold">
          No emails yet. Reload after you send one.
        </p>
      )}
      <ul className="mt-8 space-y-6">
        {emails.map(({ id, to, subject, html, at, delivery }) => (
          <li key={id} className={`${cardClass} overflow-hidden`}>
            <div className="p-5">
              <h2 className="text-heading text-lg font-semibold wrap-anywhere">
                {subject}
              </h2>
              <p className="text-muted text-[15px] leading-6 wrap-anywhere">
                To {to} at{" "}
                {at.toLocaleTimeString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  timeStyle: "short",
                })}
                . {DELIVERY[delivery]}.
              </p>
            </div>
            <iframe
              srcDoc={html.replace("<head>", '<head><base target="_blank">')}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              title={`${subject}, to ${to}`}
              className="border-line/60 h-160 w-full border-t"
            />
          </li>
        ))}
      </ul>
    </main>
  );
}
