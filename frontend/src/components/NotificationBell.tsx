import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import socketService from "@/services/socket/socket.service";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationHref,
  type AppNotification,
} from "@/lib/notificationsApi";

function showDesktopNotification(n: AppNotification) {
  if (typeof window === "undefined" || typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  try {
    const note = new Notification(n.title, { body: n.body || "", tag: n._id });
    note.onclick = () => {
      window.focus();
      note.close();
    };
  } catch {
    /* desktop notifications unavailable */
  }
}

function formatWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export default function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [liveUnread, setLiveUnread] = useState(0);

  const { data, refetch } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => fetchNotifications({ limit: 25, unread: true }),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });

  // The dropdown lists only NEW (unread) notifications; read ones drop out straight away.
  const items = (data?.items ?? []).filter((n) => !n.read);
  const unreadCount = Math.max(items.length, data?.unreadCount ?? 0, liveUnread);
  /** Take read notifications out of the list and recount. */
  const dropRead = (prev: { items: AppNotification[]; unreadCount: number } | undefined, ids: string[] | "all") => {
    if (!prev) return prev;
    if (ids === "all") return { items: [], unreadCount: 0 };
    const left = prev.items.filter((n) => !ids.includes(n._id) && !n.read);
    return { items: left, unreadCount: Math.max(0, (prev.unreadCount ?? 0) - ids.length) };
  };

  useEffect(() => {
    if (!user) return;
    void socketService.connectPanel();

    const onNew = (n: AppNotification) => {
      qc.setQueryData<{ items: AppNotification[]; unreadCount: number }>(
        ["notifications"],
        (prev) => {
          const list = prev?.items ?? [];
          if (list.some((x) => x._id === n._id)) return prev;
          return {
            items: [n, ...list].slice(0, 30),
            unreadCount: (prev?.unreadCount ?? 0) + 1,
          };
        }
      );
      setLiveUnread((c) => c + 1);
      toast({ title: n.title, description: n.body || undefined });
      showDesktopNotification(n);
    };

    socketService.onNotificationNew(onNew);
    return () => socketService.offNotificationNew(onNew);
  }, [user, qc, toast]);

  useEffect(() => {
    if (data?.unreadCount != null) setLiveUnread(0);
  }, [data?.unreadCount]);

  const markReadMut = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      // Exact count from the server.
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notifications-inbox"] });
      qc.invalidateQueries({ queryKey: ["parent-mobile-alert-count"] });
    },
  });

  const markAllMut = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      qc.setQueryData<{ items: AppNotification[]; unreadCount: number }>(["notifications"], () => ({
        items: [],
        unreadCount: 0,
      }));
      setLiveUnread(0);
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notifications-inbox"] });
      qc.invalidateQueries({ queryKey: ["parent-mobile-alert-count"] });
    },
  });

  const handleClick = useCallback(
    async (n: AppNotification) => {
      // Remove it from the bell at once (it is read now).
      qc.setQueryData<{ items: AppNotification[]; unreadCount: number }>(["notifications"], (prev) =>
        dropRead(prev, [n._id]),
      );
      setLiveUnread(0);
      try {
        if (!n.read) await markReadMut.mutateAsync(n._id);
      } catch {
        void refetch();
      }
      setOpen(false);
      if (n.path && user?.role) {
        navigate(notificationHref(user.role, n.path));
      }
    },
    [markReadMut, navigate, qc, refetch, user?.role]
  );

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) {
          void refetch();
          if (typeof Notification !== "undefined" && Notification.permission === "default") {
            void Notification.requestPermission();
          }
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 shrink-0 text-[#10244A] transition-all duration-150 ease-out hover:bg-[#EEF5FF]"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E53935] px-1 text-[10px] font-bold leading-none text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="cms-portal font-sans w-80 sm:w-96 p-0" align="end">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <p className="text-sm font-semibold">Notifications</p>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={markAllMut.isPending}
              onClick={() => markAllMut.mutate()}
            >
              Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {items.length === 0 && (
            <p className="p-4 text-sm text-muted-foreground text-center">No new notifications.</p>
          )}
          {items.map((n) => (
            <button
              key={n._id}
              type="button"
              className="w-full text-left px-3 py-2.5 border-b last:border-0 hover:bg-muted/50 transition-colors bg-primary/5"
              onClick={() => void handleClick(n)}
            >
              <p className="text-sm font-medium leading-snug">{n.title}</p>
              {n.body && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.body}</p>}
              <p className="text-[10px] text-muted-foreground mt-1">{formatWhen(n.createdAt)}</p>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
