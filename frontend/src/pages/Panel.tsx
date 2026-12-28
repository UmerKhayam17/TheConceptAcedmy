import { Navigate, useParams, Link } from "react-router-dom";
import { Suspense, lazy, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Role } from "@/lib/auth";
import { roleMeta, findModule, buildMenu, moduleHref } from "@/lib/panelMenus";
import { SYSTEM_CONFIG_SECTIONS, systemConfigHref } from "@/lib/systemConfigMenus";
import { studentManagementHref } from "@/lib/studentManagementMenus";
import { defaultTimetableSection, timetableHref } from "@/lib/timetableMenus";
import { testExamsHref } from "@/lib/testExamsMenus";
import { usePermissions } from "@/hooks/usePermissions";
import {
  applyBackendModulePermissions, ModuleKey, resolveModuleCaps,
} from "@/lib/permissions";
import {
  EXAM_SECTION_MAP,
  SYSTEM_CONFIG_SECTION_MAP,
  STUDENT_MGMT_SECTION_MAP,
  firstAccessibleSection,
  resolveHubSectionModuleKey,
} from "@/lib/sectionModuleKeys";
import type { SystemConfigSection } from "@/lib/systemConfigMenus";
import type { StudentManagementSection } from "@/lib/studentManagementMenus";
import type { TestExamsSection } from "@/lib/testExamsMenus";
import { Card } from "@/components/ui/card";
import SEO from "@/components/SEO";
import { fetchExams } from "@/lib/examApi";
import { fetchAnnouncements } from "@/lib/announcementApi";
import {
  fetchAcademyAttendanceDay,
  fetchAcademyFeeSummary,
  fetchAcademySalarySummary,
  fetchAcademyExpenseSummary,
  fetchAcademyStudents,
} from "@/lib/studentManagementApi";
import { localTodayYmd } from "@/lib/localDate";

const StudentsRecordsModule = lazy(() => import("@/components/modules/StudentsRecordsModule"));
const UsersModule = lazy(() => import("@/components/modules/UsersModule"));
const UserFormPage = lazy(() => import("@/components/modules/UserFormPage"));
const UserDetailPage = lazy(() => import("@/components/modules/UserDetailPage"));
const AttendanceModule = lazy(() => import("@/components/modules/AttendanceModule"));
const TimetableModule = lazy(() => import("@/components/modules/TimetableModule"));
const SystemConfigModule = lazy(() => import("@/components/modules/SystemConfigModule"));
const ExamsModule = lazy(() => import("@/components/modules/ExamsModule"));
const FeesModule = lazy(() => import("@/components/modules/FeesModule"));
const SalaryModule = lazy(() => import("@/components/modules/SalaryModule"));
const ExpensesModule = lazy(() => import("@/components/modules/ExpensesModule"));
const StaffAdvancesTab = lazy(() => import("@/components/modules/student-management/StaffAdvancesTab"));
const StaffAdvanceDetailPage = lazy(() => import("@/components/modules/student-management/StaffAdvanceDetailPage"));
const ChatModule = lazy(() => import("@/components/modules/ChatModule"));
const AnnouncementsModule = lazy(() => import("@/components/modules/AnnouncementsModule"));
// Reports module hidden for now
// const ReportsModule = lazy(() => import("@/components/modules/ReportsModule"));
const SettingsModule = lazy(() => import("@/components/modules/SettingsModule"));
const BackupModule = lazy(() => import("@/components/modules/BackupModule"));
const ContactModule = lazy(() => import("@/components/modules/ContactModule"));
const DatasheetsModule = lazy(() => import("@/components/modules/DatasheetsModule"));
// Permission panels temporarily hidden.
// const PermissionsModule = lazy(() => import("@/components/modules/PermissionsModule"));
const StudentManagementModule = lazy(() => import("@/components/modules/StudentManagementModule"));
// const PermissionCatalogModule = lazy(() => import("@/components/modules/PermissionCatalogModule"));
const AiAttendanceModule = lazy(() => import("@/components/modules/AiAttendanceModule"));
const StaffAttendanceModule = lazy(() => import("@/components/modules/StaffAttendanceModule"));
const LeaveModule = lazy(() => import("@/components/modules/leave/LeaveModule"));
const TeacherFeatureModule = lazy(() => import("@/components/modules/TeacherFeatureModule"));
const NotificationsModule = lazy(() => import("@/components/modules/NotificationsModule"));
const AppointmentsModule = lazy(() => import("@/components/modules/AppointmentsModule"));
const SchoolCalendarModule = lazy(() => import("@/components/modules/SchoolCalendarModule"));
const AcademicCalendarModule = lazy(() => import("@/components/modules/AcademicCalendarModule"));
const BlogModule = lazy(() => import("@/components/modules/blog/BlogModule"));
const WebsiteInquiriesModule = lazy(() => import("@/components/modules/WebsiteInquiriesModule"));
const WebsiteAchieversModule = lazy(() => import("@/components/modules/WebsiteAchieversModule"));
const WebsiteFacultyModule = lazy(() => import("@/components/modules/WebsiteFacultyModule"));
const WebsiteReviewsModule = lazy(() => import("@/components/modules/WebsiteReviewsModule"));
const BlogPostForm = lazy(() => import("@/components/modules/blog/BlogPostForm"));
const HolidaysCalendarModule = lazy(() => import("@/components/modules/HolidaysCalendarModule"));
const AdminDashboard = lazy(() => import("@/components/modules/AdminDashboard"));
const TeacherDashboard = lazy(() => import("@/components/modules/TeacherDashboard"));
const ParentDashboard = lazy(() => import("@/components/modules/ParentDashboard"));
const FinanceDashboard = lazy(() => import("@/components/modules/FinanceDashboard"));

function ModuleFallback() {
  return (
    <div className="flex min-h-[30vh] items-center justify-center px-4 text-sm text-muted-foreground">
      Loading module…
    </div>
  );
}

function LazyModule({ children }: { children: ReactNode }) {
  return <Suspense fallback={<ModuleFallback />}>{children}</Suspense>;
}

const TEACHER_FEATURE_KEYS = new Set<ModuleKey>([
  "my-classes",
  "my-subjects",
  "homework",
  "study-materials",
  "lesson-plans",
  "student-progress",
  "behaviour",
  "online-classes",
  "library",
]);

const Dashboard = ({
  role,
  name,
  modulePermissions,
  isSystemAdmin,
}: {
  role: Role;
  name: string;
  modulePermissions?: Record<string, string[]>;
  isSystemAdmin?: boolean;
}) => {
  const { perms } = usePermissions();
  const rolePerms = applyBackendModulePermissions(perms[role], modulePermissions, role, isSystemAdmin);
  const items = buildMenu(rolePerms, modulePermissions, role, isSystemAdmin).filter((m) => m.key !== "dashboard");

  const today = localTodayYmd();
  const { data: termExams = [] } = useQuery({
    queryKey: ["dashboard-term-exams"],
    queryFn: () => fetchExams(),
    enabled: role !== "parent",
    retry: false,
    staleTime: 60_000,
  });

  const { data: parentChildren = [] } = useQuery({
    queryKey: ["dashboard-parent-children"],
    queryFn: async () => {
      const r = await fetchAcademyStudents({ limit: 100 });
      return r.students;
    },
    enabled: role === "parent",
    retry: false,
    staleTime: 60_000,
  });

  const useAcademyData = role === "admin" || role === "accountant";

  const { data: feeSummary } = useQuery({
    queryKey: ["academy-fees-summary-dashboard"],
    queryFn: () => fetchAcademyFeeSummary(),
    enabled: useAcademyData,
    retry: false,
    staleTime: 60_000,
  });

  const { data: academyStudentTotal } = useQuery({
    queryKey: ["academy-students-total"],
    queryFn: async () => {
      const r = await fetchAcademyStudents({ page: 1, limit: 1 });
      return r.pagination?.total ?? r.students.length;
    },
    enabled: useAcademyData,
    retry: false,
    staleTime: 60_000,
  });

  const now = new Date();
  const dashPeriod = { month: now.getMonth() + 1, year: now.getFullYear() };

  const { data: salarySummary } = useQuery({
    queryKey: ["academy-salaries-summary-dashboard", dashPeriod],
    queryFn: () => fetchAcademySalarySummary(dashPeriod),
    enabled: useAcademyData,
    retry: false,
    staleTime: 60_000,
  });

  const { data: expenseSummary } = useQuery({
    queryKey: ["academy-expenses-summary-dashboard", dashPeriod],
    queryFn: () => fetchAcademyExpenseSummary(dashPeriod),
    enabled: useAcademyData,
    retry: false,
    staleTime: 60_000,
  });

  const { data: todayAttendance } = useQuery({
    queryKey: ["academy-attendance-today-dashboard", today],
    queryFn: () => fetchAcademyAttendanceDay({ date: today }),
    enabled: role === "admin" || role === "accountant" || role === "teacher",
    retry: false,
    staleTime: 30_000,
  });

  const { data: announcements = [] } = useQuery({
    queryKey: ["announcements-dashboard-count"],
    queryFn: () => fetchAnnouncements(),
    retry: false,
    staleTime: 60_000,
  });

  const present = todayAttendance?.summary?.present ?? 0;
  const collected = feeSummary?.totalPaid ?? 0;
  const due = feeSummary?.totalPending ?? 0;
  const termExamCount = termExams.length;
  const pendingSalary = salarySummary?.byStatus?.pending ?? 0;
  const monthExpenses = expenseSummary?.totalAmount ?? 0;
  const studentTotal = academyStudentTotal ?? 0;
  const announcementCount = announcements.length;

  const statsByRole: Record<Role, { label: string; value: string; hint: string }[]> = {
    admin: [
      { label: "Academy students", value: String(studentTotal), hint: "Registered tuition students" },
      { label: "Fees collected", value: `₨ ${collected.toLocaleString()}`, hint: "Paid vouchers (all periods)" },
      { label: "Outstanding", value: `₨ ${due.toLocaleString()}`, hint: "Pending & overdue" },
      { label: "This month expenses", value: `₨ ${monthExpenses.toLocaleString()}`, hint: "Operating costs" },
    ],
    accountant: [
      { label: "Collected", value: `₨ ${collected.toLocaleString()}`, hint: "Academy fees received" },
      { label: "Outstanding", value: `₨ ${due.toLocaleString()}`, hint: "Pending & overdue" },
      { label: "Pending salary", value: String(pendingSalary), hint: "This month vouchers" },
      { label: "Month expenses", value: `₨ ${monthExpenses.toLocaleString()}`, hint: "Academy operating costs" },
    ],
    teacher: [
      { label: "Present today", value: String(present), hint: today },
      { label: "Absent today", value: String(todayAttendance?.summary?.absent ?? "—"), hint: "Academy attendance" },
      { label: "Term exams", value: String(termExamCount), hint: "Mid / final terms" },
      { label: "Announcements", value: String(announcementCount), hint: "Published notices" },
    ],
    non_teaching_staff: [
      { label: "Announcements", value: String(announcementCount), hint: "School notices" },
      { label: "Modules", value: String(items.length), hint: "Available in your portal" },
    ],
    parent: [
      {
        label: "My children",
        value: String(parentChildren.length),
        hint: "Linked to your account",
      },
      {
        label: "Announcements",
        value: String(announcementCount),
        hint: "School notices",
      },
      {
        label: "Active",
        value: String(parentChildren.filter((s) => s.status === "active").length),
        hint: "Enrolled students",
      },
      {
        label: "Modules",
        value: String(items.length),
        hint: "Available in your portal",
      },
    ],
    student: [
      { label: "Term exams", value: String(termExamCount), hint: "See student profile" },
      { label: "Announcements", value: String(announcementCount), hint: "School notices" },
      { label: "Fees outstanding", value: due ? `₨ ${due.toLocaleString()}` : "None", hint: "Academy fees" },
      { label: "Fees collected", value: `₨ ${collected.toLocaleString()}`, hint: "All periods" },
    ],
  };

  return (
    <section>
      <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-2">
        <p className="text-sm text-muted-foreground">
          Welcome back, <span className="font-semibold text-foreground">{name}</span>
        </p>
      </div>

      <div className="px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8 sm:space-y-10">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          {statsByRole[role].map((s) => (
            <Card key={s.label} className="p-4 sm:p-5 hover:shadow-elegant transition-smooth">
              <div className="text-xs sm:text-sm text-muted-foreground">{s.label}</div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-primary mt-2 break-words">{s.value}</div>
            </Card>
          ))}
        </div>

        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-primary mb-4">Modules</h2>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
            {items.map((m) => (
              <Link key={m.key} to={moduleHref(role, m.key)}>
                <Card className="p-4 sm:p-5 group cursor-pointer hover:border-accent hover:shadow-elegant transition-smooth h-full">
                  <div className="flex items-start gap-4">
                    <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-lg bg-accent/10 grid place-items-center group-hover:bg-accent transition-smooth shrink-0">
                      <m.Icon className="h-5 w-5 text-accent group-hover:text-accent-foreground" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-primary">{m.label}</div>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

const Panel = () => {
  const { role, slug, section, action, subAction } = useParams<{
    role: Role; slug?: string; section?: string; action?: string; subAction?: string;
  }>();
  const { user: session, loading } = useAuth();
  const { perms } = usePermissions();

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center text-muted-foreground text-sm">
        Loading…
      </div>
    );
  }

  if (!session) return <Navigate to="/login" replace />;
  if (!role || !roleMeta[role as Role]) return <Navigate to={`/panel/${session.role}`} replace />;
  if (session.role !== role) return <Navigate to={`/panel/${session.role}`} replace />;

  const r = role as Role;

  // Dashboard
  if (!slug) {
    return (
      <>
        <SEO title={`${roleMeta[r].title} | The Concept`} description={`${roleMeta[r].title} dashboard.`} />
        {r === "admin" || r === "accountant" ? (
          <LazyModule>
            <AdminDashboard role={r} name={session.name} />
          </LazyModule>
        ) : r === "teacher" ? (
          <LazyModule>
            <TeacherDashboard
              role={r}
              name={session.name}
              avatarUrl={session.profileImage}
            />
          </LazyModule>
        ) : r === "parent" ? (
          <LazyModule>
            <ParentDashboard name={session.name} />
          </LazyModule>
        ) : (
          <Dashboard
            role={r}
            name={session.name}
            modulePermissions={session.modulePermissions}
            isSystemAdmin={session.isSystemAdmin}
          />
        )}
      </>
    );
  }

  // Keep Teacher Attendance on its own URL (not mixed with Student Attendance).
  if (slug === "staff-attendance") {
    return <Navigate to={moduleHref(r, "staff-attendance")} replace />;
  }

  // Legacy Administration "Users" list → Parents panel.
  if (slug === "users") {
    return <Navigate to={moduleHref(r, "parents")} replace />;
  }

  const mod = findModule(slug);
  if (!mod) return <Navigate to={`/panel/${r}`} replace />;

  const rolePerms = applyBackendModulePermissions(
    perms[r],
    session.modulePermissions,
    r,
    session.isSystemAdmin,
  );

  // Leaf key for nested hub sections (e.g. exams/date-sheet → exam-date-sheet)
  const accessKey = resolveHubSectionModuleKey(mod.key as ModuleKey, section);
  const perm = rolePerms[accessKey] ?? rolePerms[mod.key as ModuleKey];
  const caps = resolveModuleCaps(
    accessKey,
    perm,
    session.modulePermissions,
    r,
    session.isSystemAdmin,
  );
  // Hub shell caps (any leaf) used for default redirects when section is missing
  const hubCaps = resolveModuleCaps(
    mod.key as ModuleKey,
    rolePerms[mod.key as ModuleKey],
    session.modulePermissions,
    r,
    session.isSystemAdmin,
  );

  if (mod.key === "system-config" && !section) {
    const first =
      (firstAccessibleSection(
        SYSTEM_CONFIG_SECTION_MAP,
        resolveModuleCaps,
        rolePerms,
        session.modulePermissions,
        r,
        session.isSystemAdmin,
      ) as SystemConfigSection | undefined) || "academic";
    return <Navigate to={systemConfigHref(r, first)} replace />;
  }

  if (mod.key === "student-management" && !section) {
    const first =
      (firstAccessibleSection(
        STUDENT_MGMT_SECTION_MAP,
        resolveModuleCaps,
        rolePerms,
        session.modulePermissions,
        r,
        session.isSystemAdmin,
      ) as StudentManagementSection | undefined) || "classes";
    return <Navigate to={studentManagementHref(r, first)} replace />;
  }

  if (mod.key === "timetable" && !section) {
    return (
      <Navigate
        to={timetableHref(r, defaultTimetableSection({ caps: hubCaps, role: r }))}
        replace
      />
    );
  }

  if (mod.key === "exams" && !section) {
    const first =
      (firstAccessibleSection(
        EXAM_SECTION_MAP,
        resolveModuleCaps,
        rolePerms,
        session.modulePermissions,
        r,
        session.isSystemAdmin,
      ) as TestExamsSection | undefined) || "enter-tests";
    return <Navigate to={testExamsHref(r, first)} replace />;
  }
  if (!caps.canView) {
    return (
      <div className="px-6 py-12 text-center">
        <h2 className="font-display text-2xl font-bold text-primary">Access denied</h2>
        <p className="text-muted-foreground mt-2">Your role does not have access to {mod.label}.</p>
      </div>
    );
  }

  const renderModule = () => {
    // Cast: "users" is a legacy key no longer in ModuleKey but old URLs may still use it.
    switch (mod.key as string) {
      case "users":
        // Legacy URL — Administration now uses Parents / Staff / Admins.
        return <Navigate to={moduleHref(r, "parents")} replace />;
      case "parents":
        if (section === "new") {
          return <UserFormPage caps={caps} scope="parents" mode="create" />;
        }
        if (section && /^[a-f0-9]{24}$/i.test(section) && action === "edit") {
          return <UserFormPage caps={caps} scope="parents" mode="edit" userId={section} />;
        }
        if (section && /^[a-f0-9]{24}$/i.test(section)) {
          return <UserDetailPage userId={section} scope="parents" caps={caps} />;
        }
        return <UsersModule key="parents" perm={perm} caps={caps} scope="parents" />;
      case "staff-management":
        if (section === "new") {
          return <UserFormPage caps={caps} scope="staff" mode="create" />;
        }
        if (section && /^[a-f0-9]{24}$/i.test(section) && action === "edit") {
          return <UserFormPage caps={caps} scope="staff" mode="edit" userId={section} />;
        }
        if (section && /^[a-f0-9]{24}$/i.test(section)) {
          return <UserDetailPage userId={section} scope="staff" caps={caps} />;
        }
        return <UsersModule key="staff" perm={perm} caps={caps} scope="staff" />;
      case "admins":
        if (section === "new") {
          return <UserFormPage caps={caps} scope="admins" mode="create" />;
        }
        if (section && /^[a-f0-9]{24}$/i.test(section) && action === "edit") {
          return <UserFormPage caps={caps} scope="admins" mode="edit" userId={section} />;
        }
        if (section && /^[a-f0-9]{24}$/i.test(section)) {
          return <UserDetailPage userId={section} scope="admins" caps={caps} />;
        }
        return <UsersModule key="admins" perm={perm} caps={caps} scope="admins" />;
      case "student-management": return (
        <StudentManagementModule perm={perm} caps={caps} section={section} action={action} subAction={subAction} />
      );
      case "students":      return (
        <StudentsRecordsModule perm={perm} caps={caps} section={section} action={action} />
      );
      case "attendance":    return <AttendanceModule perm={perm} caps={caps} />;
      case "staff-attendance": return <StaffAttendanceModule caps={caps} />;
      case "ai-attendance": return <AiAttendanceModule caps={caps} />;
      case "system-config": return <SystemConfigModule caps={caps} section={section} action={action} />;
      case "timetable":     return <TimetableModule caps={caps} section={section} role={r} />;
      case "exams":         return <ExamsModule perm={perm} caps={caps} section={section} action={action} subAction={subAction} />;
      case "finance-dashboard": return <FinanceDashboard />;
      case "fees":          return <FeesModule perm={perm} caps={caps} />;
      case "salary":        return <SalaryModule perm={perm} caps={caps} section={section} action={action} />;
      case "expenses":      return <ExpensesModule perm={perm} caps={caps} />;
      case "advances-loans":
        // /panel/:role/advances-loans/:advanceId → one advance / loan
        if (section && /^[a-f0-9]{24}$/i.test(section)) {
          return <StaffAdvanceDetailPage advanceId={section} caps={caps} />;
        }
        return <StaffAdvancesTab caps={caps} />;
      case "chat":          return <ChatModule user={session} perm={perm} caps={caps} />;
      case "announcements": return <AnnouncementsModule perm={perm} caps={caps} />;
      case "blog":
        if (section === "new" && caps.canCreate) return <BlogPostForm role={r} />;
        if (section && action === "edit" && caps.canEdit) return <BlogPostForm role={r} postId={section} />;
        return <BlogModule caps={caps} role={r} />;
      case "inquiries":     return <WebsiteInquiriesModule caps={caps} />;
      case "achievers":     return <WebsiteAchieversModule caps={caps} />;
      case "faculty":       return <WebsiteFacultyModule caps={caps} />;
      case "reviews":       return <WebsiteReviewsModule caps={caps} />;
      case "notifications": return <NotificationsModule />;
      case "parent-meetings": return <AppointmentsModule />;
      case "leave":         return <LeaveModule role={r} caps={caps} section={section} />;
      case "school-calendar": return <SchoolCalendarModule />;
      case "academic-calendar": return <AcademicCalendarModule />;
      case "holidays": return <HolidaysCalendarModule caps={caps} />;
      // Reports module hidden for now
      // case "reports":       return <ReportsModule />;
      case "datasheets":    return <DatasheetsModule perm={perm} caps={caps} />;
      // Permission panels temporarily hidden.
      // case "permissions":   return <PermissionsModule perm={perm} caps={caps} />;
      // case "permission-catalog": return <PermissionCatalogModule role={r} />;
      case "settings":      return <SettingsModule />;
      case "backup":        return <BackupModule />;
      case "contact":       return <ContactModule />;
      default:
        if (TEACHER_FEATURE_KEYS.has(mod.key as ModuleKey)) {
          return <TeacherFeatureModule moduleKey={mod.key as ModuleKey} caps={caps} />;
        }
        return <div className="p-6 text-muted-foreground">Module coming soon.</div>;
    }
  };

  const configSection =
    mod.key === "system-config"
      ? SYSTEM_CONFIG_SECTIONS.find((s) => s.key === section)
      : undefined;
  const headerTitle = configSection?.label || mod.label;

  return (
    <>
      <SEO title={`${headerTitle} | ${roleMeta[r].title}`} description={mod.desc} />
      {renderModule()}
    </>
  );
};

export default Panel;
