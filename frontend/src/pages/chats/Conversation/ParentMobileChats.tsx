import { useEffect, useMemo, useState } from "react";
import { MessageCircle, Search, Users2, X } from "lucide-react";
import api, {
  clearUnread,
  useChatUi,
  useConversations,
  useGetOrCreateDirect,
  userIdStr,
} from "@/services/socket/chat.api";
import socketService from "@/services/socket/socket.service";
import { useQueryClient } from "@tanstack/react-query";
import ParentChildSelectBanner, {
  conversationBelongsToChild,
  useParentSelectedChild,
} from "@/components/modules/parent/ParentChildSelectBanner";
import ParentEmptyMessage from "@/components/modules/parent/ParentEmptyMessage";
import ParentMobilePageHeader from "@/components/modules/parent/ParentMobilePageHeader";
import { cn } from "@/lib/utils";
import { useAppBack } from "@/hooks/useAppBack";

type StaffUser = {
  _id: string;
  name?: string;
  designation?: string;
  roleName?: string;
  role?: { name?: string } | string;
  profile_image?: string;
  profileImage?: string;
  onlineStatus?: string;
};

function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "?";
}

function roleKey(user: { designation?: string; roleName?: string; role?: { name?: string } | string }) {
  const designation = String(user.designation || "").trim();
  if (designation) return designation;
  const raw = user.roleName || (typeof user.role === "object" ? user.role?.name : "") || "";
  const labels: Record<string, string> = {
    admin: "Admin",
    teacher: "Teacher",
    accountant: "Accounts",
    non_teaching_staff: "Staff",
    parent: "Parent",
  };
  return labels[raw] || "Staff";
}

function MintAvatar({ name, online }: { name: string; online?: boolean }) {
  return (
    <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#DBEAFE] text-sm font-bold text-[#0867cc]">
      {initials(name)}
      {online ? (
        <span className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#22C55E]" />
      ) : null}
    </span>
  );
}

/** Phone chat list — parent app; teachers get the same screen without the child filter. */
export default function ParentMobileChats({ role = "parent" }: { role?: "parent" | "teacher" }) {
  const isTeacher = role === "teacher";
  const goBack = useAppBack("/panel/teacher");
  const qc = useQueryClient();
  const { myId, setActiveId } = useChatUi();
  const { data: list = [], isLoading } = useConversations();
  const [search, setSearch] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [chip, setChip] = useState<"all" | "unread" | "parents" | "staff">("all");
  const { selected, children } = useParentSelectedChild({ enabled: !isTeacher });

  const siblingNames = children.map((child) => child.studentName || "");
  const childName = selected?.studentName || "";

  const childScoped = useMemo(
    () =>
      isTeacher
        ? list
        : list.filter((conversation) =>
            conversationBelongsToChild(conversation, childName, siblingNames),
          ),
    [list, childName, siblingNames, isTeacher],
  );

  const unreadTotal = childScoped.reduce((sum, conversation) => {
    const mine = conversation.participants?.find(
      (participant) => userIdStr(participant.userId) === userIdStr(myId),
    );
    return sum + (Number(mine?.unreadCount) || 0);
  }, 0);

  // A direct chat only shows once a message has been sent in it (groups always show).
  const started = childScoped.filter(
    (conversation) => conversation.type === "group" || Boolean(conversation.lastMessageAt || conversation.lastMessagePreview),
  );
  const unreadOf = (conversation: (typeof list)[number]) =>
    Number(
      conversation.participants?.find((participant) => userIdStr(participant.userId) === userIdStr(myId))?.unreadCount,
    ) || 0;
  const roleOf = (conversation: (typeof list)[number]) => {
    const other = conversation.participants?.find((participant) => userIdStr(participant.userId) !== userIdStr(myId));
    return roleKey(other?.userId || {});
  };
  const filtered = started
    .filter((conversation) => {
      if (chip === "unread") return unreadOf(conversation) > 0;
      if (chip === "parents") return conversation.type !== "group" && roleOf(conversation) === "Parent";
      if (chip === "staff") return conversation.type === "group" || roleOf(conversation) !== "Parent";
      return true;
    })
    .sort((a, b) => String(b.lastMessageAt || "").localeCompare(String(a.lastMessageAt || "")))
    .filter((conversation) => {
    const other = conversation.participants?.find(
      (participant) => userIdStr(participant.userId) !== userIdStr(myId),
    );
    const name = conversation.type === "group"
      ? conversation.title
      : other?.userId?.name || "";
    const preview = conversation.lastMessagePreview || "";
    const title = roleKey(other?.userId || {});
    const hay = `${name} ${preview} ${title}`.toLowerCase();
    return hay.includes(search.trim().toLowerCase());
  });

  const openConversation = (conversation) => {
    setActiveId(conversation._id);
    clearUnread(qc, conversation._id, myId);
    socketService.joinConversation(conversation._id);
    socketService.markRead(conversation._id);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <ParentMobilePageHeader
        title="Chats"
        onBack={isTeacher ? goBack : undefined}
        titleExtra={
          unreadTotal > 0 ? (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#F43F5E] px-1.5 text-[11px] font-bold text-white">
              {unreadTotal > 9 ? "9+" : unreadTotal}
            </span>
          ) : null
        }
      />

      {isTeacher ? <div className="mb-3" /> : <ParentChildSelectBanner className="mb-3" />}

      <div className="space-y-3 px-4">
        <label className="flex h-12 items-center gap-2 rounded-2xl border border-[#d7e6f5] bg-white px-4 shadow-[0_5px_12px_#194a8112]">
          <Search className="h-5 w-5 shrink-0 text-[#94A3B8]" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={isTeacher ? "Search parents, staff, messages..." : "Search by name, class, message..."}
            className="w-full bg-transparent text-[15px] text-[#17324A] outline-none placeholder:text-[#94A3B8]"
          />
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Show">
          {(
            [
              ["all", `All (${started.length})`],
              ["unread", `Unread${unreadTotal ? ` (${unreadTotal > 99 ? "99+" : unreadTotal})` : ""}`],
              ...(isTeacher ? ([["parents", "Parents"], ["staff", "Staff"]] as const) : []),
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={chip === k}
              onClick={() => setChip(k)}
              className={cn(
                "h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold",
                chip === k ? "bg-[#0867cc] text-white" : "border border-[#E2E8F0] bg-white text-[#64748B]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-3 flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-24">
        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[72px] animate-pulse rounded-2xl bg-[#F1F5F9]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-[22px] bg-[#EFF6FF] text-[#0867cc]">
              <MessageCircle className="h-8 w-8" />
            </span>
            <p className="mt-3 text-[17px] font-extrabold text-[#08215a]">
              {search.trim() ? "No matching chats" : chip === "unread" ? "You're all caught up" : "No conversations yet"}
            </p>
            <p className="mt-1 max-w-[16rem] text-[13.5px] text-[#64748B]">
              {search.trim()
                ? "Try another name or word."
                : chip === "unread"
                  ? "No unread messages."
                  : isTeacher
                    ? "Start a chat with a parent or a staff member."
                    : `Start a chat with school staff about ${selected?.studentName || "your child"}.`}
            </p>
            {!search.trim() && chip !== "unread" ? (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="mt-4 inline-flex h-11 items-center gap-2 rounded-2xl bg-[#0870da] px-5 text-[14px] font-bold text-white shadow-sm"
              >
                <MessageCircle className="h-4 w-4" /> Start a chat
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="overflow-hidden rounded-[22px] border border-[#E7EEF3] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.05)]" aria-label="Conversations">
            {filtered.map((conversation, index) => {
              const other = conversation.participants?.find(
                (participant) => userIdStr(participant.userId) !== userIdStr(myId),
              );
              const person = other?.userId || {};
              const isGroup = conversation.type === "group";
              const name = isGroup ? conversation.title || "Group" : person.name || "Staff";
              const unread = unreadOf(conversation);
              const role = isGroup ? "Group" : roleKey(person);
              return (
                <li key={conversation._id} className={cn(index > 0 && "border-t border-[#F1F5F9]")}>
                  <button
                    type="button"
                    onClick={() => openConversation(conversation)}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-[#F8FAFC]"
                  >
                    <ChatAvatar name={name} online={person.onlineStatus === "online"} group={isGroup} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cn("truncate text-[15.5px] text-[#0F172A]", unread ? "font-extrabold" : "font-bold")}>{name}</span>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                            role === "Parent" ? "bg-[#DCFCE7] text-[#15803D]" : role === "Group" ? "bg-[#EDE9FE] text-[#6D28D9]" : "bg-[#DBEAFE] text-[#1D4ED8]",
                          )}
                        >
                          {role}
                        </span>
                        <span className={cn("ml-auto shrink-0 text-[11.5px]", unread ? "font-bold text-[#16A34A]" : "font-medium text-[#94A3B8]")}>
                          {chatTime(conversation.lastMessageAt)}
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <span className={cn("min-w-0 flex-1 truncate text-[13px]", unread ? "font-semibold text-[#17324A]" : "text-[#64748B]")}>
                          {conversation.lastMessagePreview || (isGroup ? "Group created" : "")}
                        </span>
                        {unread ? (
                          <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#16A34A] px-1.5 text-[11px] font-bold text-white">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label="New chat"
          className="fixed bottom-[calc(96px+var(--safe-bottom,0px))] right-4 z-30 flex h-12 items-center gap-2 rounded-full bg-[#0870da] px-5 text-[14px] font-bold text-white shadow-[0_10px_24px_#0870da55] md:hidden"
        >
          <MessageCircle className="h-5 w-5" /> New chat
        </button>
      </div>

      {sheetOpen ? <NewChatSheet teacher={isTeacher} onClose={() => setSheetOpen(false)} /> : null}
    </div>
  );
}

function NewChatSheet({ onClose, teacher = false }: { onClose: () => void; teacher?: boolean }) {
  const getOrCreate = useGetOrCreateDirect();
  const [query, setQuery] = useState("");
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      api.searchUsers(query, teacher ? 500 : 80)
        .then((res) => {
          if (!cancelled) setStaff(res.users || []);
        })
        .catch(() => {
          if (!cancelled) setStaff([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, query ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, teacher]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter((person) =>
      `${person.name || ""} ${roleKey(person)}`.toLowerCase().includes(q),
    );
  }, [staff, query]);

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/35">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div className="relative flex max-h-[86dvh] w-full flex-col rounded-t-[28px] bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="flex justify-center pt-2">
          <span className="h-1.5 w-10 rounded-full bg-slate-200" />
        </div>
        <div className="flex items-start justify-between px-5 pb-2 pt-3">
          <div>
            <h2 className="text-lg font-bold text-[#17324A]">+ New Chat</h2>
            <p className="text-xs text-slate-400">{teacher ? "Select a parent or staff member to message" : "Select a staff member to message"}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new chat"
            className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 pb-3">
          <label className="flex h-11 items-center gap-2 rounded-xl bg-[#F4F7FB] px-3 text-slate-400">
            <Search className="h-4 w-4" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search staff or parents..."
              className="w-full bg-transparent text-sm text-[#17324A] outline-none placeholder:text-slate-400"
            />
          </label>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#64748B]">{teacher ? "PARENTS & STAFF" : "SCHOOL STAFF"}</p>
          <p className="mb-2 mt-3 text-[10px] font-semibold tracking-[0.16em] text-[#94A3B8]">APP INSTALLED</p>
          {loading ? <ParentEmptyMessage className="min-h-[30vh]">Loading staff…</ParentEmptyMessage> : null}
          {!loading && visible.length === 0 ? (
            <ParentEmptyMessage className="min-h-[30vh]">No staff found.</ParentEmptyMessage>
          ) : null}
          <ul>
            {visible.map((person) => (
              <li key={person._id} className="flex items-center gap-3 border-b border-[#F1F5F9] py-3">
                <MintAvatar name={person.name || "Staff"} online={person.onlineStatus === "online"} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-[#17324A]">{person.name}</p>
                    {teacher ? (
                      <span className="rounded-full bg-[#E5F8E8] px-2 py-0.5 text-[10px] font-semibold text-[#3D8C40]">
                        {roleKey(person)}
                      </span>
                    ) : null}
                    <span className="rounded-full bg-[#E5F8E8] px-2 py-0.5 text-[10px] font-semibold text-[#3D8C40]">
                      Active
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-400">{roleKey(person)}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Message ${person.name}`}
                  disabled={getOrCreate.isPending}
                  onClick={() => {
                    getOrCreate.mutate(person._id);
                    onClose();
                  }}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#0870da] text-white"
                >
                  <MessageCircle className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}


const AVATAR_TONES = [
  "bg-[#DBEAFE] text-[#1D4ED8]",
  "bg-[#DCFCE7] text-[#15803D]",
  "bg-[#EDE9FE] text-[#6D28D9]",
  "bg-[#FEF3C7] text-[#B45309]",
  "bg-[#FCE7F3] text-[#BE185D]",
  "bg-[#CFFAFE] text-[#0E7490]",
];

/** Coloured initials avatar (colour stays the same for a name) with an online dot. */
function ChatAvatar({ name, online, group }: { name: string; online?: boolean; group?: boolean }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span className={cn("relative grid h-12 w-12 shrink-0 place-items-center rounded-full text-[15px] font-extrabold", AVATAR_TONES[h % AVATAR_TONES.length])}>
      {group ? <Users2 className="h-5 w-5" /> : initials(name)}
      {online ? <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-[#22C55E]" /> : null}
    </span>
  );
}

/** WhatsApp-style time: today → "3:45 PM", yesterday → "Yesterday", this week → "Mon", else "8 Dec". */
function chatTime(value?: string) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
