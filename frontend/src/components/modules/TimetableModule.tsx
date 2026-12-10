import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import type { Role } from "@/lib/auth";
import type { ModuleActionCaps } from "@/lib/permissions";
import {
  defaultTimetableSection,
  findTimetableSection,
  getTimetableSections,
  type TimetableSection,
} from "@/lib/timetableMenus";
import { useSessionScope } from "@/components/modules/timetable/SessionBar";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import GridTab from "@/components/modules/timetable/GridTab";
import ClassBoardTab from "@/components/modules/timetable/ClassBoardTab";
import MyScheduleTab from "@/components/modules/timetable/MyScheduleTab";
import SectionDashboardTab from "@/components/modules/timetable/SectionDashboardTab";
import ParentChildScheduleTab from "@/components/modules/timetable/ParentChildScheduleTab";
import ParentMobileTimetable from "@/components/modules/parent/ParentMobileTimetable";

const TimetableModule = ({
  caps,
  section: sectionParam,
  role,
}: {
  caps: ModuleActionCaps;
  section?: string;
  role: Role;
}) => {
  const { user } = useAuth();
  const { sessionId } = usePanelSession();
  const phone = usePhoneLayout();
  const { isAll, writable } = useSessionScope(sessionId);

  const canManage = (caps.canEdit || caps.canCreate) && writable;
  const isTeacher = user?.role === "teacher";
  const isParentOrStudent = role === "parent" || role === "student";
  const section: TimetableSection = sectionParam
    ? findTimetableSection(sectionParam, { caps, role })
    : defaultTimetableSection({ caps, role });

  const allowed = getTimetableSections({ caps, role }).map((s) => s.key);
  if (sectionParam && !allowed.includes(sectionParam as TimetableSection)) {
    // relative="path": go up one URL segment (…/timetable/view → …/timetable/mine), not to the site root.
    return <Navigate to={`../${section}`} relative="path" replace />;
  }

  return (
    <>
      {isAll ? (
        <p className="px-4 sm:px-6 lg:px-8 py-8 text-sm text-muted-foreground">
          Pick a specific academic session to view or edit timetables. “All sessions” is for searchable lists in Student Management and Fees.
        </p>
      ) : (
        <>
          {section === "builder" && canManage && <GridTab sessionId={sessionId} caps={caps} />}
          {section === "builder" && !canManage && (
            <p className="px-4 sm:px-6 lg:px-8 py-8 text-sm text-muted-foreground">
              Timetable builder is available on the active session only. Switch to the active session to edit, or open Class board / Section view to browse this session.
            </p>
          )}
          {section === "board" && !isParentOrStudent && (
            <ClassBoardTab
              sessionId={sessionId}
              caps={{
                ...caps,
                canCreate: canManage ? caps.canCreate : false,
                canEdit: canManage ? caps.canEdit : false,
                canDelete: canManage ? caps.canDelete : false,
              }}
            />
          )}
          {section === "view" && role === "parent" && phone && (
            <ParentMobileTimetable sessionId={sessionId} />
          )}
          {section === "view" && isParentOrStudent && !(role === "parent" && phone) && (
            <ParentChildScheduleTab sessionId={sessionId} />
          )}
          {section === "view" && !isParentOrStudent && (
            <SectionDashboardTab sessionId={sessionId} />
          )}
          {section === "mine" && (isTeacher || caps.canEdit || caps.canCreate) && (
            <MyScheduleTab sessionId={sessionId} />
          )}
        </>
      )}
    </>
  );
};

function usePhoneLayout() {
  const [phone, setPhone] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const sync = () => setPhone(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return phone;
}

export default TimetableModule;
