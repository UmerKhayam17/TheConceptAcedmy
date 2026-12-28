import type { ComponentType } from "react";
import { useLocation } from "react-router-dom";
import { useAppBack } from "@/hooks/useAppBack";
import { ArrowLeft, ChevronRight, Menu } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import NotificationBell from "@/components/NotificationBell";
import PanelUserMenu from "@/components/PanelUserMenu";
import type { SessionUser } from "@/lib/auth";
import { cn } from "@/lib/utils";
import AcademicSessionHeaderSelector from "./AcademicSessionHeaderSelector";
import HeaderDateDisplay from "./HeaderDateDisplay";
import HeaderGlobalSearch from "./HeaderGlobalSearch";
import { usePanelSession } from "./PanelSessionContext";

function SidebarToggle() {
  const { toggleSidebar } = useSidebar();

  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label="Toggle sidebar"
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
        "text-[#10244A] transition-all duration-150 ease-out",
        "hover:bg-[#EEF5FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E0]/35",
      )}
    >
      <Menu className="h-5 w-5" aria-hidden />
    </button>
  );
}

function PageIdentity({
  title,
  icon: Icon,
  breadcrumbParent,
  breadcrumbCurrent,
  showBreadcrumb = true,
}: {
  title: string;
  icon: ComponentType<{ className?: string }>;
  breadcrumbParent: string;
  breadcrumbCurrent: string;
  showBreadcrumb?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
      <Icon className="h-6 w-6 shrink-0 text-[#1769E0]" aria-hidden />
      <div className="min-w-0 leading-tight">
        <h1 className="truncate text-[18px] font-bold leading-6 text-[#10244A] sm:text-[19px]">
          {title}
        </h1>
        {showBreadcrumb ? (
          <nav aria-label="Breadcrumb" className="mt-0.5 hidden items-center gap-1 sm:flex">
            <span className="truncate text-[11px] text-slate-400">{breadcrumbParent}</span>
            <ChevronRight className="h-3 w-3 shrink-0 text-slate-300" aria-hidden />
            <span className="truncate text-[11px] font-medium text-slate-500">{breadcrumbCurrent}</span>
          </nav>
        ) : null}
      </div>
    </div>
  );
}

/** Teacher phone title bar — same look as the parent app: back to home, title, menu. */
/** Teacher phone app names: tests + exams marks entry is "Mark Exams", report cards are "Results". */
function teacherPhoneTitle(pathname: string, title: string) {
  if (/\/exams\/(enter-tests|term-exams)(\/|$)/.test(pathname)) return "Mark Exams";
  if (/\/exams\/report-card(\/|$)/.test(pathname)) return "Results";
  if (/\/leave\/new$/.test(pathname)) return "Apply for Leave";
  return title;
}

function TeacherPhoneBar({ title }: { title: string }) {
  const goBack = useAppBack("/panel/teacher");
  const { pathname } = useLocation();
  title = teacherPhoneTitle(pathname, title);
  const { setOpenMobile } = useSidebar();
  return (
    <div className="bg-white px-4 pb-2.5 pt-[calc(var(--safe-top)+0.5rem)] md:hidden">
      <div className="relative flex h-10 items-center">
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          className="relative z-10 grid h-9 w-9 place-items-center rounded-full bg-[#DBEAFE] text-[#1F2937]"
        >
          <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2.25} />
        </button>
        <h1 className="absolute inset-x-12 truncate text-center text-[20px] font-extrabold tracking-tight text-[#111827]">
          {title}
        </h1>
        <button
          type="button"
          onClick={() => setOpenMobile(true)}
          aria-label="Open menu"
          className="relative z-10 ml-auto grid h-9 w-9 place-items-center rounded-full bg-[#DBEAFE] text-[#1F2937]"
        >
          <Menu className="h-[18px] w-[18px]" strokeWidth={2.25} />
        </button>
      </div>
    </div>
  );
}

export default function PanelPageHeader({
  user,
  title,
  icon,
  breadcrumbParent,
  breadcrumbCurrent,
  showSession,
  allowAllSessions = true,
  showSearch = true,
}: {
  user: SessionUser;
  title: string;
  icon: ComponentType<{ className?: string }>;
  breadcrumbParent: string;
  breadcrumbCurrent: string;
  showSession: boolean;
  allowAllSessions?: boolean;
  showSearch?: boolean;
}) {
  const { pathname } = useLocation();
  const { sessionId, setSessionId, headerSearch, setHeaderSearch } = usePanelSession();
  // Teachers: no session picker (locked to the current session) and no search row on phones.
  const showMobileExtras = user.role === "teacher" ? false : showSession || showSearch;
  const showBreadcrumb = user.role !== "parent";
  const parentPhoneHome =
    user.role === "parent" &&
    (pathname === "/panel/parent" ||
      pathname === "/panel/parent/" ||
      pathname.startsWith("/panel/parent/chat") ||
      pathname.startsWith("/panel/parent/notifications") ||
      pathname.startsWith("/panel/parent/announcements") ||
      pathname.startsWith("/panel/parent/attendance") ||
      pathname.startsWith("/panel/parent/exams/date-sheet") ||
      pathname.startsWith("/panel/parent/exams/report-card") ||
      pathname.startsWith("/panel/parent/timetable") ||
      pathname.startsWith("/panel/parent/settings") ||
      pathname.startsWith("/panel/parent/contact") ||
      pathname.startsWith("/panel/parent/parent-meetings") ||
      pathname.startsWith("/panel/parent/leave") ||
      pathname.startsWith("/panel/parent/students"));

  const isTeacher = user.role === "teacher";
  // Teacher phone: home and chats draw their own app-style headers.
  const teacherHome =
    isTeacher &&
    (pathname === "/panel/teacher" || pathname === "/panel/teacher/" || pathname.startsWith("/panel/teacher/chat"));

  return (
    <header
      className={cn(
        "sticky top-0 z-30 w-full shrink-0 border-b border-[#DCE4EF] bg-white",
        (parentPhoneHome || teacherHome) && "hidden md:block",
      )}
    >
      {isTeacher ? <TeacherPhoneBar title={title} /> : null}
      <div
        className={cn(
          "h-[72px] w-full items-center justify-between gap-3 px-4 sm:px-5 lg:px-6",
          isTeacher ? "hidden md:flex" : "flex",
        )}
      >
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <SidebarToggle />
          <PageIdentity
            title={title}
            icon={icon}
            breadcrumbParent={breadcrumbParent}
            breadcrumbCurrent={breadcrumbCurrent}
            showBreadcrumb={showBreadcrumb}
          />
        </div>

        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3.5 lg:gap-4">
          {showSession && (
            <AcademicSessionHeaderSelector
              sessionId={sessionId}
              onSessionChange={setSessionId}
              allowAllSessions={allowAllSessions}
              className="hidden md:flex"
            />
          )}
          {showSearch && (
            <HeaderGlobalSearch
              value={headerSearch}
              onChange={setHeaderSearch}
              className="hidden md:block"
            />
          )}
          <NotificationBell />
          <HeaderDateDisplay />
          <PanelUserMenu user={user} variant="portal" />
        </div>
      </div>

      {showMobileExtras && (
        <div className="flex items-center gap-2 border-t border-[#EEF2F7] bg-white px-4 py-2 md:hidden">
          {showSession && (
            <AcademicSessionHeaderSelector
              sessionId={sessionId}
              onSessionChange={setSessionId}
              allowAllSessions={allowAllSessions}
              className="w-[140px]"
            />
          )}
          {showSearch && (
            <HeaderGlobalSearch
              value={headerSearch}
              onChange={setHeaderSearch}
              className="min-w-0 w-auto max-w-none flex-1"
            />
          )}
        </div>
      )}
    </header>
  );
}
