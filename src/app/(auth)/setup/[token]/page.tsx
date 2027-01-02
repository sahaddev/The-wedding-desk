import type { Metadata } from "next";
import { AS_ROLE, coupleNames } from "@/modules/email/messages";
import { getCurrentUser } from "@/modules/auth/current-user";
import { openInvite } from "@/modules/team/team";
import { AccountPage } from "../../account-page";
import { LinkEnded } from "../../link-ended";
import { JoinForm } from "./join-form";

export const metadata: Metadata = {
  title: "Join the wedding | The Wedding Desk",
  robots: { index: false, follow: false },
  referrer: "no-referrer", // the address holds a secret
};

/** Where an invite's link leads. Opening it changes nothing: only the button does. */
export default async function SetupPage({ params }: PageProps<"/setup/[token]">) {
  const { token } = await params;
  const invite = await openInvite(token, (await getCurrentUser())?.id);
  const welcome = "You’re part of the celebration.";
  if (!invite) {
    return (
      <AccountPage
        welcome={welcome}
        welcomeText="Your invite is one new link away."
        title="This link has ended"
        subtitle="Ask the person who added you to send a new one."
      >
        <LinkEnded />
      </AccountPage>
    );
  }
  const couple = coupleNames(invite.couple);
  return (
    <AccountPage
      welcome={welcome}
      welcomeText={`${couple}’s wedding, planned together.`}
      title={`Join ${couple}’s wedding`}
      subtitle={`You’ve been added as ${AS_ROLE[invite.role]}.`}
    >
      <JoinForm token={token} email={invite.email} way={invite.way} />
    </AccountPage>
  );
}
