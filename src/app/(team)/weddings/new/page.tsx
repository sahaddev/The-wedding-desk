import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { indianToday } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { getRemovals } from "@/modules/team/team";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { Onboarding } from "./onboarding";

export const metadata: Metadata = {
  title: "Create your wedding | The Wedding Desk",
  robots: { index: false },
};

export default async function NewWeddingPage() {
  const user = await requireUser();
  const weddings = await getMyWeddings(user.id);
  if (weddings.some(({ isCreator }) => isCreator)) redirect("/weddings");
  return (
    <Onboarding
      today={indianToday()}
      hasOtherWedding={weddings.length > 0}
      removals={await getRemovals(user.id)}
    />
  );
}
