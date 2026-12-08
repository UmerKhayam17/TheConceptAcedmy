import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bell, ClipboardCheck, Home, MessageCircle } from "lucide-react";
import { moduleHref } from "@/lib/panelMenus";
import { fetchNotifications } from "@/lib/notificationsApi";
import { useAuth } from "@/hooks/useAuth";
import { useConversations, userIdStr } from "@/services/socket/chat.api";
import { CurvedTabBar, Tab } from "@/components/modules/parent/ParentMobileTabBar";

const ROLE = "teacher" as const;

/** Teacher phone bottom bar — same design as the parent app. */
export default function TeacherMobileTabBar() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const onHome = pathname === "/panel/teacher" || pathname === "/panel/teacher/";

  const { data: alerts } = useQuery({
    queryKey: ["teacher-mobile-alert-count", user?.id],
    queryFn: () => fetchNotifications({ limit: 80 }),
    enabled: Boolean(user),
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const alertCount = useMemo(
    () => (alerts?.items || []).filter((item) => !item.read).length,
    [alerts?.items],
  );

  const { data: conversations = [] } = useConversations();
  const myId = String(user?.id || "");
  const chatUnread = useMemo(
    () =>
      conversations.reduce((sum, conversation) => {
        const fromMine = Number((conversation as { myUnreadCount?: number }).myUnreadCount);
        if (Number.isFinite(fromMine) && fromMine > 0) return sum + fromMine;
        const mine = conversation.participants?.find(
          (participant: { userId?: unknown; unreadCount?: number }) => userIdStr(participant.userId) === myId,
        );
        return sum + (Number(mine?.unreadCount) || 0);
      }, 0),
    [conversations, myId],
  );

  const attendanceHref = moduleHref(ROLE, "attendance");
  return (
    <CurvedTabBar
      ariaLabel="Teacher navigation"
      flush
      homeTo="/panel/teacher"
      left={
        <>
          <Tab to="/panel/teacher" label="Home" active={onHome} icon={Home} />
          <Tab
            to={attendanceHref}
            label="Attendance"
            active={pathname.startsWith(attendanceHref)}
            icon={ClipboardCheck}
          />
        </>
      }
      right={
        <>
          <Tab
            to={moduleHref(ROLE, "notifications")}
            label="Alerts"
            active={pathname.includes("/notifications")}
            icon={Bell}
            badge={alertCount}
          />
          <Tab
            to={moduleHref(ROLE, "chat")}
            label="Chats"
            active={pathname.includes("/chat")}
            icon={MessageCircle}
            badge={chatUnread}
          />
        </>
      }
    />
  );
}
