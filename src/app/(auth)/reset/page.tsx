import type { Metadata } from "next";
import { AccountPage } from "../account-page";
import { RequestForm } from "./request-form";

export const metadata: Metadata = {
  title: "Reset your password | The Wedding Desk",
  robots: { index: false },
};

export default function ResetPage() {
  return (
    <AccountPage
      welcome="It happens to everyone."
      welcomeText="You’ll be back with your wedding plans in a minute."
      title="Forgot your password?"
      subtitle="We’ll email you a link to choose a new one."
    >
      <RequestForm />
    </AccountPage>
  );
}
