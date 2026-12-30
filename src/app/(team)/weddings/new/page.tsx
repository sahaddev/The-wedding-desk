import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { indianToday } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { Onboarding } from "./onboarding";

export const metadata: Metadata = {
  title: "Create your wedding | The Wedding Desk",
  robots: { index: false },
};

export default async function NewWeddingPage() {
  const user = await requireUser();
  if ((await getMyWeddings(user.id)).length > 0) redirect("/weddings");
  return <Onboarding today={indianToday()} />;
}
