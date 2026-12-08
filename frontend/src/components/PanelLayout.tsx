import { useEffect, useMemo } from "react";
import { Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { SidebarProvider } from "@/components/ui/sidebar";
import PanelSidebar from "./PanelSidebar";
import PanelMobileNav from "./PanelMobileNav";
import { useAuth } from "@/hooks/useAuth";
import { usePanelRealtime } from "@/hooks/usePanelRealtime";
import type { Role } from "@/lib/auth";
import { resolvePanelPageMeta } from "@/lib/panelPageMeta";
import PanelPageHeader from "@/components/panel-header/PanelPageHeader";
import {
  PanelSessionProvider,
  usePanelSession,
} from "@/components/panel-header/PanelSessionContext";
import SessionScopeBanner from "@/components/panel-header/SessionScopeBanner";
import { hideBootSplash } from "@/lib/bootSplash";
import AcademyLoader from "@/components/AcademyLoader";
import OfflineBanner from "@/components/OfflineBanner";
import TeacherOfflineSync from "@/components/modules/teacher/TeacherOfflineSync";
import ParentOfflineSync from "@/components/modules/parent/ParentOfflineSync";
import { useTeacherPhoneLayout } from "@/components/modules/teacher/useTeacherPhoneLayout";
import { useChipRowScroll } from "@/hooks/useChipRowScroll";

function PanelChrome({ user }: { user: NonNullable<ReturnType<typeof useAuth>["user"]> }) {
  const { pathname } = useLocation();
  const { role, slug, section, action } = useParams<{
    role: Role;
    slug?: string;
    section?: string;
    action?: string;
  }>();
  const { setAllowAllSessions, setHeaderSearch, apiSessionId } = usePanelSession();
  const teacherPhone = user.role === "teacher";
  useTeacherPhoneLayout(teacherPhone);
  useChipRowScroll(user.role === "teacher" || user.role === "parent");

  const meta = useMemo(
    () => resolvePanelPageMeta((role as Role) || user.role, pathname, { slug, section, action }),
    [role, user.role, pathname, slug, section, action],
  );

  useEffect(() => {
    setAllowAllSessions(meta.allowAllSessions);
  }, [meta.allowAllSessions, setAllowAllSessions]);

  // Clear header search when navigating between pages
  useEffect(() => {
    setHeaderSearch("");
  }, [pathname, setHeaderSearch]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <OfflineBanner />
      {user.role === "parent" && <ParentOfflineSync userId={user.id} panelSessionId={apiSessionId} />}
      {user.role === "teacher" && <TeacherOfflineSync userId={user.id} sessionId={apiSessionId} />}
      <PanelPageHeader
        user={user}
        title={meta.title}
        icon={meta.icon}
        breadcrumbParent={meta.breadcrumbParent}
        breadcrumbCurrent={meta.breadcrumbCurrent}
        showSession={meta.showSession && user.role !== "teacher"}
        allowAllSessions={meta.allowAllSessions}
      />
      {meta.showSession && user.role !== "teacher" && <SessionScopeBanner />}
      <main
        data-teacher-phone={teacherPhone ? "" : undefined}
        className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain"
      >
        <Outlet />
      </main>
      <PanelMobileNav user={user} />
    </div>
  );
}

const PanelLayout = () => {
  const { user, loading } = useAuth();

  useEffect(() => {
    document.body.classList.add("cms-active");
    // Outer document scroll would hide the panel header under the browser chrome.
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    return () => document.body.classList.remove("cms-active");
  }, []);

  // Hide the bottom tab bar while the soft keyboard is open (otherwise
  // adjustResize lifts the nav up and it sits on top of the keyboard).
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const sync = () => {
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      if (covered > 120) document.body.dataset.keyboardOpen = "1";
      else delete document.body.dataset.keyboardOpen;
    };

    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      delete document.body.dataset.keyboardOpen;
    };
  }, []);

  usePanelRealtime(Boolean(user));

  useEffect(() => {
    if (!loading && user) hideBootSplash();
  }, [loading, user]);

  if (loading) {
    return (
      <AcademyLoader
        web={
          <div className="min-h-screen flex flex-col items-center justify-center gap-2 bg-white text-muted-foreground text-sm">
            <span>Restoring your session…</span>
            <span className="text-xs text-muted-foreground/80">Please wait — do not refresh</span>
          </div>
        }
      />
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  return (
    <SidebarProvider className="h-full max-h-full min-h-0 overflow-hidden !min-h-0">
      <div className="cms-root flex h-full max-h-full w-full overflow-hidden bg-white">
        <PanelSidebar user={user} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <PanelSessionProvider lockToActive={user.role === "teacher"}>
            <PanelChrome user={user} />
          </PanelSessionProvider>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default PanelLayout;
