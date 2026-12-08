import { useAuth } from "@/hooks/useAuth";
import ParentAppointments from "@/components/modules/appointments/ParentAppointments";
import TeacherAppointments from "@/components/modules/appointments/TeacherAppointments";
import TeacherMobileMeetings from "@/components/modules/teacher/TeacherMobileMeetings";
import { usePhoneLayout } from "@/components/modules/teacher/usePhoneLayout";

/** Parent ↔ teacher meeting booking (panel slug `parent-meetings`). */
export default function AppointmentsModule() {
  const { user } = useAuth();
  const phone = usePhoneLayout();
  if (user?.role === "parent") return <ParentAppointments />;
  if (user?.role === "teacher") return phone ? <TeacherMobileMeetings /> : <TeacherAppointments />;
  return <TeacherAppointments adminView />;
}
