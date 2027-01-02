import type { Metadata } from "next";
import { connection } from "next/server";
import { getUploadPage } from "@/modules/photos/uploads";
import { GuestUpload } from "./guest-upload";
import { Message, UploadShell } from "./shell";

// It names nobody, because chat apps and browsers keep a page's title.
export const metadata: Metadata = {
  title: "Share your photos | The Wedding Desk",
  description: "Add your photos from the celebration.",
  robots: { index: false, follow: false },
  referrer: "no-referrer", // the address is what lets people add photos
};

/** What an event's QR code opens. It shows no photos, times, places or other events. */
export default async function GuestUploadPage({ params }: PageProps<"/u/[token]">) {
  await connection();
  const { token } = await params;
  const page = await getUploadPage(token);
  if (!page) {
    return (
      <UploadShell>
        <Message icon="info" title="This QR code no longer works">
          Please ask the family for the new one.
        </Message>
      </UploadShell>
    );
  }
  const { brideName, groomName, eventName, isFull } = page;
  const couple = `${brideName} & ${groomName}`;
  return (
    <UploadShell>
      <GuestUpload token={token} couple={couple} eventName={eventName} wasFull={isFull} />
    </UploadShell>
  );
}
