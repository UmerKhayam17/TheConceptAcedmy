import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import {
  Bell,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCheck,
  ChevronRight,
  FileText,
  Megaphone,
  MessageSquare,
  Monitor,
  Receipt,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import ParentChildSelectBanner, {
  notificationBelongsToChild,
  useParentSelectedChild,
} from "@/components/modules/parent/ParentChildSelectBanner";
import ParentEmptyMessage from "@/components/modules/parent/ParentEmptyMessage";
import ParentMobilePageHeader from "@/components/modules/parent/ParentMobilePageHeader";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationHref,
  resolveParentNotificationHref,
  type AppNotification,
} from "@/lib/notificationsApi";
import { cn } from "@/lib/utils";

type AlertRole = "parent" | "teacher";

/** Where tapping an alert goes: parent app screens, or the teacher page the alert points at. */
function hrefFor(n: AppNotification, role: AlertRole): string | null {
  if (role === "teacher") return n.path ? notificationHref("teacher", n.path) : null;
  return resolveParentNotificationHref(n);
}

function visualFor(n: AppNotification): { label: string; Icon: LucideIcon } {
  const blob = `${n.type} ${n.moduleKey} ${n.resource} ${n.path} ${n.title}`.toLowerCase();
  if (/appointment|meeting/.test(blob)) return { label: "Meetings", Icon: CalendarClock };
  if (n.moduleKey === "leave") return { label: "Leave", Icon: CalendarDays };
  if (/chat|message/.test(blob)) return { label: "Chat", Icon: MessageSquare };
  if (/lesson/.test(blob)) return { label: "Lesson Plans", Icon: Monitor };
  if (/attendance|absent/.test(blob)) return { label: "Attendance", Icon: CalendarDays };
  if (/fee|challan|voucher|due|unpaid/.test(blob)) return { label: "Fees", Icon: Receipt };
  if (/homework/.test(blob)) return { label: "Homework", Icon: BookOpen };
  if (/announce|notice/.test(blob)) return { label: "Notice Board", Icon: Megaphone };
  if (/report.?card|result|marks/.test(blob)) return { label: "Results", Icon: FileText };
  if (/exam|date-sheet|assessment/.test(blob)) return { label: "Date Sheet", Icon: FileText };
  if (/timetable|schedule/.test(blob)) return { label: "Timetable", Icon: CalendarDays };
  if (resolveParentNotificationHref(n)) return { label: "Open", Icon: Bell };
  return { label: "", Icon: Bell };
}

function timeLabel(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function AlertCard({
  item,
  role,
  onOpen,
}: {
  item: AppNotification;
  role: AlertRole;
  onOpen: (item: AppNotification) => void;
}) {
  const { label, Icon } = visualFor(item);
  const canOpen = Boolean(hrefFor(item, role));
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="flex w-full items-start gap-2.5 rounded-[16px] bg-white px-3 py-2.5 text-left shadow-[0_6px_16px_rgba(15,23,42,0.04)] active:bg-[#F8FAFC]"
    >
      <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F3F6F8] text-[#0867cc]">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="block text-[14px] font-bold leading-5 text-[#111827]">{item.title}</span>
          {item.createdAt ? (
            <span className="shrink-0 pt-0.5 text-[11px] font-semibold text-[#A8B3C0]">
              {timeLabel(item.createdAt)}
            </span>
          ) : null}
        </span>
        {item.body ? (
          <span className="mt-0.5 line-clamp-2 block text-[12px] leading-4 text-[#64748B]">{item.body}</span>
        ) : null}
        <span className="mt-1.5 flex items-center gap-2">
          {label ? (
            <span className="inline-flex rounded-full bg-[#DBEAFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0870da]">
              {label}
            </span>
          ) : null}
          {!item.read ? (
            <span className="h-1.5 w-1.5 rounded-full bg-[#0867cc]" aria-label="Unread" />
          ) : null}
        </span>
      </span>
      {canOpen ? <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-[#C0C8D2]" /> : null}
    </button>
  );
}

function Section({
  label,
  items,
  role,
  onOpen,
}: {
  label: string;
  items: AppNotification[];
  role: AlertRole;
  onOpen: (item: AppNotification) => void;
}) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="mb-1.5 flex items-center gap-1.5 px-0.5 text-[12px] font-semibold text-[#94A3B8]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#94A3B8]" />
        {label} ({items.length})
      </h2>
      <div className="space-y-1.5">
        {items.map((item) => (
          <AlertCard key={item._id} item={item} role={role} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

/** Phone alerts list — parent app; teachers get the same screen without the child filter. */
export default function ParentMobileAlerts({ role = "parent" }: { role?: AlertRole }) {
  const isTeacher = role === "teacher";
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { selected, children, selectedStudentId } = useParentSelectedChild({ enabled: !isTeacher });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["notifications-inbox", false],
    // The list saved on the phone can miss alerts that came while the app was closed.
    refetchOnMount: "always",
    queryFn: () => fetchNotifications({ limit: 80 }),
    enabled: Boolean(user),
  });

  const items = useMemo(() => {
    const all = data?.items ?? [];
    if (isTeacher) return all;
    return all.filter((item) => notificationBelongsToChild(item, selected, children));
  }, [data?.items, selected, children, selectedStudentId, isTeacher]);

  const unseen = items.filter((item) => !item.read);
  const seen = items.filter((item) => item.read);

  const markOne = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: (_result, id) => {
      const markList = (prev?: { items: AppNotification[]; unreadCount: number }) => {
        if (!prev) return prev;
        const nextItems = prev.items.map((item) =>
          item._id === id ? { ...item, read: true } : item,
        );
        return {
          items: nextItems,
          unreadCount: nextItems.filter((item) => !item.read).length,
        };
      };
      qc.setQueryData(["notifications-inbox", false], markList);
      qc.setQueryData(["notifications"], markList);
      qc.invalidateQueries({ queryKey: ["parent-mobile-alert-count"] });
      qc.invalidateQueries({ queryKey: ["teacher-mobile-alert-count"] });
      qc.invalidateQueries({ queryKey: ["parent-dashboard-notifications"] });
    },
  });

  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications-inbox"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["parent-mobile-alert-count"] });
      qc.invalidateQueries({ queryKey: ["teacher-mobile-alert-count"] });
      toast.success("All alerts marked as read");
    },
    onError: () => toast.error("Could not update alerts"),
  });

  const openNotification = async (item: AppNotification) => {
    if (!item.read) {
      try {
        await markOne.mutateAsync(item._id);
      } catch {
        /* still open */
      }
    }
    const href = hrefFor(item, role);
    if (href) {
      navigate(href);
      return;
    }
    toast.message("Marked as seen");
  };

  return (
    <div className="flex min-h-full flex-col bg-white">
      {isTeacher ? <div className="h-3" /> : <ParentMobilePageHeader title="Notifications" />}

      {isTeacher ? null : <ParentChildSelectBanner className="mb-3" />}

      {isTeacher && unseen.length > 0 ? (
        <div className="mb-3 flex items-center justify-between px-4">
          <span className="text-[13px] font-semibold text-[#64748B]">
            {unseen.length} unread alert{unseen.length === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            onClick={() => markAll.mutate()}
            disabled={markAll.isPending}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#DBEAFE] px-3.5 text-[13px] font-bold text-[#0867cc] disabled:opacity-60"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all as read
          </button>
        </div>
      ) : null}

      <div
        className={cn(
          "flex flex-1 flex-col px-4 pb-5",
          (unseen.length > 0 || seen.length > 0) && "space-y-3",
        )}
      >
        {isLoading ? (
          <div className="space-y-1.5">
            <div className="h-16 animate-pulse rounded-[16px] bg-white/70" />
            <div className="h-16 animate-pulse rounded-[16px] bg-white/70" />
          </div>
        ) : null}
        {isError ? (
          <ParentEmptyMessage>Could not load alerts.</ParentEmptyMessage>
        ) : null}
        {!isLoading && !isError && items.length === 0 ? (
          <ParentEmptyMessage>
            {isTeacher ? "No alerts yet." : `No alerts for ${selected?.studentName || "this student"} yet.`}
          </ParentEmptyMessage>
        ) : null}
        <Section label="Unseen" items={unseen} role={role} onOpen={(item) => void openNotification(item)} />
        <Section label="Seen" items={seen} role={role} onOpen={(item) => void openNotification(item)} />
      </div>
    </div>
  );
}
