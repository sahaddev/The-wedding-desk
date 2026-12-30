import type { Metadata } from "next";
import { ButtonLink } from "@/app/_home/ui";
import { canResetPassword } from "@/modules/auth/accounts";
import { AccountPage } from "../../account-page";
import { LinkEnded } from "../../link-ended";
import { NewPasswordForm } from "./new-password-form";

export const metadata: Metadata = {
  title: "Choose a new password | The Wedding Desk",
  robots: { index: false, follow: false },
  referrer: "no-referrer", // the address holds a secret
};

export default async function NewPasswordPage({ params }: PageProps<"/reset/[token]">) {
  const { token } = await params;
  const works = await canResetPassword(token);
  return (
    <AccountPage
      welcome="A fresh start."
      welcomeText="Your wedding plans are right where you left them."
      title={works ? "Choose a new password" : "This link has ended"}
      subtitle={
        works
          ? "You’ll be logged out on your other devices."
          : "Reset links work once, and only for 1 hour."
      }
    >
      {works ? (
        <NewPasswordForm token={token} />
      ) : (
        <LinkEnded>
          <div className="flex flex-col">
            <ButtonLink href="/reset" look="primary">
              Send a new link
            </ButtonLink>
          </div>
        </LinkEnded>
      )}
    </AccountPage>
  );
}
