/**
 * components/Conversation/ConversationSidebar.jsx
 * WhatsApp-exact sidebar style
 */

import React, { useEffect, useState } from "react";
import { useConversations, useChatUi, userIdStr } from "@/services/socket/chat.api";
import { Search, MessageSquarePlus, Users2, PanelLeftClose, PanelLeftOpen, MoreVertical } from "lucide-react";
import ConversationItem from "./ConversationItem";
import NewChatModal from "./NewChatModal";
import NewGroupModal from "./NewGroupModal";

export default function ConversationSidebar({ collapsed, setCollapsed }) {
  const { myId } = useChatUi();
  const { data: list = [], isLoading: loading } = useConversations();
  const [search,  setSearch]  = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showGrp, setShowGrp] = useState(false);
  // The empty-chat screen's "New chat" / "New group" cards open these dialogs.
  useEffect(() => {
    const openNew = () => setShowNew(true);
    const openGroup = () => setShowGrp(true);
    window.addEventListener("chat:new-chat", openNew);
    window.addEventListener("chat:new-group", openGroup);
    return () => {
      window.removeEventListener("chat:new-chat", openNew);
      window.removeEventListener("chat:new-group", openGroup);
    };
  }, []);
  const [searchFocused, setSearchFocused] = useState(false);

  const [chip, setChip] = useState<"all" | "unread" | "groups" | "direct">("all");
  const unreadOf = (c) =>
    Number(c.participants?.find((p) => userIdStr(p.userId) === userIdStr(myId))?.unreadCount) || 0;
  const totalUnread = list.reduce((n, c) => n + unreadOf(c), 0);
  const filtered = list.filter((c) => {
    if (chip === "unread" && !unreadOf(c)) return false;
    if (chip === "groups" && c.type !== "group") return false;
    if (chip === "direct" && c.type === "group") return false;
    const name =
      c.type === "group"
        ? c.title
        : c.participants?.find((p) => userIdStr(p.userId) !== userIdStr(myId))?.userId?.name || "";
    return String(name || "").toLowerCase().includes(search.toLowerCase());
  });
  const chips: [typeof chip, string][] = [
    ["all", `All${list.length ? ` (${list.length})` : ""}`],
    ["unread", `Unread${totalUnread ? ` (${totalUnread > 99 ? "99+" : totalUnread})` : ""}`],
    ["groups", "Groups"],
    ["direct", "Direct"],
  ];

  return (
    <div
      className={`${collapsed ? "w-full md:w-0 md:overflow-hidden" : "w-full md:w-[320px] lg:w-[340px] xl:w-[370px]"} transition-all duration-300 flex-shrink-0 flex flex-col h-full bg-white md:border-r md:border-[#E3EAF3]`}
    >
      {/* ── Header ──────────────────────────────────────── */}
      <div className="flex flex-shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-3.5">
        <div className="min-w-0">
          <h2 className="text-[19px] font-extrabold tracking-tight text-[#0F2A4A]">Messages</h2>
          <p className="truncate text-[12px] text-[#7A8899]">
            {totalUnread ? `${totalUnread} unread` : "Teachers, staff and parents"}
          </p>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGrp(true)}
            className="grid h-9 w-9 place-items-center rounded-xl border border-[#E3EAF3] text-[#41556B] transition-colors hover:bg-[#F1F6FD] hover:text-[#0867cc]"
            title="New group"
            aria-label="New group"
          >
            <Users2 size={18} />
          </button>
          <button
            type="button"
            onClick={() => setShowNew(true)}
            className="flex h-9 items-center gap-1.5 rounded-xl bg-[#0867cc] px-3 text-[13px] font-semibold text-white shadow-[0_4px_12px_#0867cc33] transition-colors hover:bg-[#0759b3]"
            title="New chat"
          >
            <MessageSquarePlus size={16} /> <span className="hidden sm:inline">New chat</span>
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="hidden h-9 w-9 place-items-center rounded-xl text-[#7A8899] transition-colors hover:bg-[#F1F6FD] md:grid"
            title={collapsed ? "Show chat list" : "Hide chat list"}
            aria-label={collapsed ? "Show chat list" : "Hide chat list"}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
      </div>

      {/* ── Search ────────────────────────────────────── */}
      <div className="flex-shrink-0 px-4 pb-2">
        <div
          className={`flex h-10 items-center gap-2 rounded-xl border px-3 transition-colors ${searchFocused ? "border-[#0867cc] bg-white" : "border-transparent bg-[#F1F4F8]"}`}
        >
          <Search size={16} className="flex-shrink-0 text-[#8A99AB]" />
          <input
            type="text"
            placeholder="Search chats"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            className="min-w-0 flex-1 bg-transparent text-[14px] text-[#24364B] outline-none placeholder:text-[#8A99AB]"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="text-[#8A99AB] hover:text-[#24364B]">
              ✕
            </button>
          )}
        </div>
      </div>

      {/* ── Filters ───────────────────────────────────── */}
      <div className="flex flex-shrink-0 gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Show">
        {chips.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={chip === k}
            onClick={() => setChip(k)}
            className={`h-8 flex-shrink-0 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors ${chip === k ? "bg-[#0867cc] text-white" : "bg-[#F1F4F8] text-[#53667B] hover:bg-[#E6ECF4]"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── List ──────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto border-t border-[#EEF2F7]">
        {loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-[#F1F4F8]" />
            ))}
          </div>
        ) : (
          filtered.map((conv) => <ConversationItem key={conv._id} conversation={conv} />)
        )}
        {!loading && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-[14px] font-semibold text-[#24364B]">
              {search ? "No matching chats" : chip === "unread" ? "You're all caught up" : "No conversations yet"}
            </p>
            <p className="mt-1 text-[12.5px] text-[#7A8899]">
              {search || chip !== "all" ? "Try another search or filter." : "Start a chat or create a group."}
            </p>
          </div>
        )}
      </div>

      {showNew && <NewChatModal onClose={() => setShowNew(false)} />}
      {showGrp && <NewGroupModal onClose={() => setShowGrp(false)} />}
    </div>
  );
}