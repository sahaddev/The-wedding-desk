import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/auth/current-user";
import { AccountPage } from "../account-page";
import { LogInForm } from "./login-form";

export const metadata: Metadata = {
  title: "Log in | The Wedding Desk",
  robots: { index: false },
};

export default async function LogInPage() {
  if (await getCurrentUser()) redirect("/weddings");
  return (
    <AccountPage
      welcome="Welcome back to the celebrations."
      welcomeText="Your events, families and tasks are right where you left them."
      title="Log in"
      subtitle="Pick up your wedding plans."
    >
      <LogInForm />
    </AccountPage>
  );
}
