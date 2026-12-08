import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import type { ModuleActionCaps, PermLevel } from "@/lib/permissions";
import {
  DEFAULT_TEST_EXAMS_SECTION,
  findTestExamsSection,
  isClassTestId,
  isClassTestSeriesId,
  isExamId,
  isTestExamsSection,
  testExamsHref,
  type TestExamsSection,
} from "@/lib/testExamsMenus";
import ClassTestMarksPage from "./exams/ClassTestMarksPage";
import ClassTestSeriesPage from "./exams/ClassTestSeriesPage";
import ClassTestsPanel from "./exams/ClassTestsPanel";
import TermExamsPanel from "./exams/TermExamsPanel";
import ExamMarksPage from "./exams/ExamMarksPage";
import DateSheetPanel from "./exams/DateSheetPanel";
import TeacherMobileDateSheet from "./teacher/TeacherMobileDateSheet";
import TeacherMobileMarks from "./teacher/TeacherMobileMarks";
import DateSheetDetailPage from "./exams/DateSheetDetailPage";
import ReportCardPanel from "./exams/ReportCardPanel";
import ReportCardDetailPage from "./exams/ReportCardDetailPage";
import ParentExamsPanel from "./parent/ParentExamsPanel";
import ParentDateSheetPanel from "./parent/ParentDateSheetPanel";
import ParentMobileDateSheet from "./parent/ParentMobileDateSheet";
import ParentReportCardPanel from "./parent/ParentReportCardPanel";
import ParentMobileReportCard from "./parent/ParentMobileReportCard";

const ExamsModule = ({
  perm: _perm,
  caps,
  section: sectionParam,
  action,
  subAction,
}: {
  perm: PermLevel;
  caps: ModuleActionCaps;
  section?: string;
  action?: string;
  subAction?: string;
}) => {
  const { user } = useAuth();
  const role = user?.role;
  const isParent = role === "parent";
  const phone = usePhoneLayout();

  if (!sectionParam || sectionParam === "assign") {
    return <Navigate to={DEFAULT_TEST_EXAMS_SECTION} replace />;
  }

  // Parents: child results only — never staff scheduling / marks entry screens.
  if (isParent) {
    if (!isTestExamsSection(sectionParam) || action) {
      return <Navigate to={role ? testExamsHref(role, "term-exams") : ".."} replace />;
    }
    const section: TestExamsSection = findTestExamsSection(sectionParam);
    if (section === "date-sheet") {
      return phone ? <ParentMobileDateSheet /> : <ParentDateSheetPanel />;
    }
    if (section === "report-card") {
      return phone ? <ParentMobileReportCard /> : <ParentReportCardPanel />;
    }
    // ParentExamsPanel owns its own page padding.
    return <ParentExamsPanel section={section} />;
  }

  if (sectionParam === "enter-tests" && action === "series" && subAction && isClassTestSeriesId(subAction)) {
    if (!role) return null;
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-6">
        <ClassTestSeriesPage seriesId={subAction} role={role} caps={caps} />
      </div>
    );
  }

  if (sectionParam === "enter-tests" && action && isClassTestId(action)) {
    if (!role) return null;
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-6">
        <ClassTestMarksPage testId={action} role={role} caps={caps} />
      </div>
    );
  }

  if (sectionParam === "enter-tests" && action) {
    return <Navigate to={role ? testExamsHref(role, "enter-tests") : ".."} replace />;
  }

  if (sectionParam === "term-exams" && action && isExamId(action)) {
    if (!role) return null;
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-6">
        <ExamMarksPage examId={action} role={role} caps={caps} />
      </div>
    );
  }

  if (sectionParam === "term-exams" && action) {
    return <Navigate to={role ? testExamsHref(role, "term-exams") : ".."} replace />;
  }

  if (
    sectionParam === "date-sheet" &&
    action === "batch" &&
    subAction &&
    isClassTestId(subAction)
  ) {
    if (!role) return null;
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-6">
        <DateSheetDetailPage paperId={subAction} role={role} />
      </div>
    );
  }

  if (sectionParam === "date-sheet" && action) {
    return <Navigate to={role ? testExamsHref(role, "date-sheet") : ".."} replace />;
  }

  if (
    sectionParam === "report-card" &&
    (action === "test" || action === "exam") &&
    subAction &&
    isClassTestId(subAction)
  ) {
    if (!role) return null;
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-6">
        <ReportCardDetailPage kind={action} id={subAction} role={role} caps={caps} />
      </div>
    );
  }

  if (sectionParam === "report-card" && action) {
    return <Navigate to={role ? testExamsHref(role, "report-card") : ".."} replace />;
  }

  if (!isTestExamsSection(sectionParam)) {
    return <Navigate to={`../${DEFAULT_TEST_EXAMS_SECTION}`} replace />;
  }

  const section: TestExamsSection = findTestExamsSection(sectionParam);

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6">
      {section === "enter-tests" && (role === "teacher" && phone ? <TeacherMobileMarks /> : <ClassTestsPanel caps={caps} />)}
      {section === "term-exams" && (role === "teacher" && phone ? <TeacherMobileMarks initialKind="exam" /> : <TermExamsPanel caps={caps} />)}
      {section === "date-sheet" && (role === "teacher" && phone ? <TeacherMobileDateSheet /> : <DateSheetPanel />)}
      {section === "report-card" && <ReportCardPanel caps={caps} />}
    </div>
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

export default ExamsModule;
