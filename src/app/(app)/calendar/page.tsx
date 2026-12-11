import { requireUser } from "@/lib/auth";
import { CalendarView } from "./calendar-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calendar" };

export default async function CalendarPage() {
  const user = await requireUser();
  return <CalendarView role={user.role} />;
}
