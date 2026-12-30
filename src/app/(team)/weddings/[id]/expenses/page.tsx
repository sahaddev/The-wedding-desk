import type { Metadata } from "next";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard, loadExpenseChoices, loadExpenses } from "../load-wedding";
import { TeamShell } from "../team-shell";
import { ExpenseBoard } from "./expense-board";

export const metadata: Metadata = {
  title: "Expenses | The Wedding Desk",
  robots: { index: false },
};

/** For admins, the bride and the groom. Managers see "Page not found". */
export default async function ExpensesPage({
  params,
}: PageProps<"/weddings/[id]/expenses">) {
  const user = await requireUser();
  const [expenses, choices] = await Promise.all([
    loadExpenses(params),
    loadExpenseChoices(params),
  ]);
  const [dashboard, weddings] = await Promise.all([
    loadDashboard(params),
    getMyWeddings(user.id),
  ]);
  const { id, timeZone } = dashboard.wedding;
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="expenses"
    >
      <main className="mx-auto max-w-240 px-4 pt-3 pb-12 max-md:pb-0 md:px-8 lg:py-10">
        <ExpenseBoard
          weddingId={id}
          expenses={expenses}
          choices={choices}
          timeZone={timeZone}
        />
      </main>
    </TeamShell>
  );
}
