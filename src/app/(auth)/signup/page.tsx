import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/auth/current-user";
import { AccountPage } from "../account-page";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Create your account | The Wedding Desk",
  robots: { index: false },
};

export default async function SignUpPage() {
  if (await getCurrentUser()) redirect("/weddings");
  return (
    <AccountPage
      welcome="Let the celebrations begin."
      welcomeText="Your events, families and tasks, together in one place."
      title="Create your account"
      subtitle="It's the first step to your wedding plans."
    >
      <SignUpForm />
    </AccountPage>
  );
}
