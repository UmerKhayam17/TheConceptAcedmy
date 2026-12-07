import { useAuth } from "@/hooks/useAuth";
import ParentAppointments from "@/components/modules/appointments/ParentAppointments";
import TeacherAppointments from "@/components/modules/appointments/TeacherAppointments";

/** Parent ↔ teacher meeting booking (panel slug `parent-meetings`). */
export default function AppointmentsModule() {
  const { user } = useAuth();
  if (user?.role === "parent") return <ParentAppointments />;
  if (user?.role === "teacher") return <TeacherAppointments />;
  return <TeacherAppointments adminView />;
}
