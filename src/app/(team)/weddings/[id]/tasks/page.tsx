import type { Metadata } from "next";
import { todayIn } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard, loadEvents, loadTasks, loadTeamNames } from "../load-wedding";
import { TeamShell } from "../team-shell";
import { TaskBoard } from "./task-board";

export const metadata: Metadata = {
  title: "Tasks | The Wedding Desk",
  robots: { index: false },
};

export default async function TasksPage({ params }: PageProps<"/weddings/[id]/tasks">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, tasks, team, events] = await Promise.all([
    getMyWeddings(user.id),
    loadTasks(params),
    loadTeamNames(params),
    loadEvents(params),
  ]);
  const { id, timeZone } = dashboard.wedding;
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="tasks"
    >
      <main className="mx-auto max-w-240 px-4 pt-3 pb-12 max-md:pb-0 md:px-8 lg:py-10">
        <TaskBoard
          weddingId={id}
          tasks={tasks}
          team={team}
          events={events.map((event) => ({ id: event.id, name: event.name }))}
          today={todayIn(timeZone)}
        />
      </main>
    </TeamShell>
  );
}
