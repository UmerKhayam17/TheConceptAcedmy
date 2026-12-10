/**
 * components/Chat/ChatWindow.jsx
 *
 * MODIFICATION:
 *  - handleMentionClick(userId): calls api.getOrCreateDirect(userId),
 *    then dispatches setActiveConversation to open that DM.
 *    If user clicks their own @mention (shouldn't happen but just in case)
 *    it's silently ignored.
 */
import React, { useEffect, useRef, useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import socketService from "@/services/socket/socket.service";
import ChatHeader from "./ChatHeader";
import {
  useChatUi,
  useConversations,
  useMessages,
  useSmartJump,
  clearUnread,
  prependConversation,
  fetchOlderMessages,
} from "@/services/socket/chat.api";
import MessageList                        from "../Message/MessageList";
import MessageInput                       from "../Message/MessageInput";
import PinnedMessageBar                   from "../Message/PinnedMessageBar";
import ForwardMessageModal                from "../Message/ForwardMessageModal";
import api                                from "@/services/socket/chat.api";

// ── WhatsApp-style toast ─────────────────────────────────────────────────────
function NoAccessToast({ message, onDismiss }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 3500);
    return () => clearTimeout(t);
  }, [onDismiss]);
  return (
    <div
      className="absolute bottom-20 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
      style={{ animation: "waFadeUp .2s ease-out" }}
    >
      <div
        className="flex items-center gap-2 text-white text-[13px] px-4 py-2 rounded-lg shadow-xl whitespace-nowrap"
        style={{ background: "rgba(11,20,26,0.87)" }}
      >
        🔒 {message}
      </div>
      <style>{`
        @keyframes waFadeUp {
          from { opacity:0; transform:translate(-50%,8px); }
          to   { opacity:1; transform:translate(-50%,0);   }
        }
      `}</style>
    </div>
  );
}

// ── Subtle "opening conversation…" overlay ───────────────────────────────────
function OpeningDMToast() {
  return (
    <div
      className="absolute bottom-20 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
      style={{ animation: "waFadeUp .2s ease-out" }}
    >
      <div
        className="flex items-center gap-2 text-white text-[13px] px-4 py-2 rounded-lg shadow-xl whitespace-nowrap"
        style={{ background: "rgba(8,103,204,0.92)" }}
      >
        💬 Opening conversation…
      </div>
      <style>{`
        @keyframes waFadeUp {
          from { opacity:0; transform:translate(-50%,8px); }
          to   { opacity:1; transform:translate(-50%,0);   }
        }
      `}</style>
    </div>
  );
}


type ChatWindowProps = {
  conversationId: string;
  canParticipate?: boolean;
  onBack?: () => void;
  /** Passed by ChatPage; not used here yet. */
  collapsed?: boolean;
  setCollapsed?: (value: boolean) => void;
};

export default function ChatWindow({ conversationId, canParticipate = true, onBack }: ChatWindowProps) {
  const qc = useQueryClient();
  const { myId, setActiveId } = useChatUi();
  const { data: bucket, isLoading: messagesLoading } = useMessages(conversationId);
  const { data: allConversations = [] } = useConversations();
  const conv = allConversations.find((c) => String(c._id) === String(conversationId));

  const [replyToMessage, setReplyToMessage] = useState(null);
  const [forwardMessage, setForwardMessage] = useState(null);
  const [noAccessMsg,    setNoAccessMsg]    = useState(null);
  const [openingDM,      setOpeningDM]      = useState(false);

  const messageListRef = useRef(null);
  const hasFetched     = useRef(false);
  const prevConvRef    = useRef(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // ── Sync URL param ─────────────────────────────────────────
  useEffect(() => {
    if (!conversationId) return;
    setSearchParams(
      (prev) => { prev.set("conversationId", conversationId); return prev; },
      { replace: true }
    );
  }, [conversationId]);

  // ── Join room, mark read, fetch messages ───────────────────
  useEffect(() => {
    if (!conversationId) return;

    if (prevConvRef.current && prevConvRef.current !== conversationId) {
      socketService.chat?.emit("conversation:blur", { conversationId: prevConvRef.current });
    }
    prevConvRef.current = conversationId;

    socketService.joinConversation(conversationId);
    socketService.markRead(conversationId);
    clearUnread(qc, conversationId, myId);

    if (!bucket || bucket.messages.length === 0) hasFetched.current = false;
    if (!hasFetched.current) {
      qc.invalidateQueries({ queryKey: ["chat", "messages", conversationId] });
      hasFetched.current = true;
    }
  }, [conversationId, qc, myId, bucket]);

  // ── Re-mark read on focus ──────────────────────────────────
  useEffect(() => {
    if (!conversationId) return;
    const onFocus = () => {
      socketService.markRead(conversationId);
      clearUnread(qc, conversationId, myId);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [conversationId, myId, qc]);

  // ── Blur on unmount ────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (conversationId) {
        socketService.chat?.emit("conversation:blur", { conversationId });
      }
    };
  }, [conversationId]);

  const loadMore = () => {
    if (!bucket?.hasMore || bucket?.loading) return;
    const oldest = bucket.messages[0];
    fetchOlderMessages(qc, conversationId, oldest?.createdAt);
  };

  // ── Direct jump (already-loaded messages) ─────────────────
  const jumpToMessage = useCallback((messageId) => {
    messageListRef.current?.jumpToMessage(messageId);
  }, []);

  // ── Smart jump (loads more pages if needed) ───────────────
  const { smartJump } = useSmartJump(conversationId, jumpToMessage);

  // ── Forward origin jump ───────────────────────────────────
  const handleForwardJump = useCallback(
    (originalMessageId, originalConvId) => {
      if (!originalMessageId) return;
      if (!originalConvId || originalConvId === conversationId) {
        smartJump(originalMessageId);
        return;
      }
      const targetConv = allConversations.find((c) => c._id === originalConvId);
      setNoAccessMsg(
        targetConv
          ? "Original message is in another conversation."
          : "You don't have access to the original conversation."
      );
    },
    [conversationId, allConversations, smartJump]
  );

  // ── Mention click → open DM ───────────────────────────────
  const handleMentionClick = useCallback(
    async (userId) => {
      if (!userId) return;
      // Don't open a DM with yourself
      if (String(userId) === String(myId)) return;

      // If we already have a direct conv with this user in the list, just switch
      const existing = allConversations.find(
        (c) =>
          c.type === "direct" &&
          c.participants?.some(
            (p) => String(p.userId?._id || p.userId) === String(userId)
          )
      );

      if (existing) {
        setActiveId(existing._id);
        socketService.joinConversation(existing._id);
        socketService.markRead(existing._id);
        clearUnread(qc, existing._id, myId);
        return;
      }

      // Otherwise create/fetch via API
      setOpeningDM(true);
      try {
        const res  = await api.getOrCreateDirect(userId);
        const conv = res.conversation;
        if (!conv) throw new Error("No conversation returned");

        prependConversation(qc, conv);
        setActiveId(conv._id);
        socketService.joinConversation(conv._id);
        socketService.markRead(conv._id);
        clearUnread(qc, conv._id, myId);
      } catch (err) {
        console.error("[handleMentionClick] failed:", err);
        setNoAccessMsg("Could not open conversation with this user.");
      } finally {
        setOpeningDM(false);
      }
    },
    [myId, allConversations, qc, setActiveId]
  );

  const pinnedMessages = conv?.pinnedMessages || [];

  return (
    <div
      className="flex flex-col h-full relative overflow-hidden"
      style={{ background: "#F4F7FB" }}
    >
      {/* Wallpaper */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ backgroundImage: "radial-gradient(#dfe6ef 1px, transparent 1px)", backgroundSize: "22px 22px", opacity: 0.7 }}
      />
      {/* Content */}
      <div className="relative flex flex-col h-full z-10">
        <ChatHeader
          conversation={conv}
          onJumpToMessage={jumpToMessage}
          onSmartJump={smartJump}
          onBack={onBack}
        />

        {pinnedMessages.length > 0 && (
          <PinnedMessageBar
            pinnedMessages={pinnedMessages}
            onJumpToMessage={smartJump}
          />
        )}

        <MessageList
          ref={messageListRef}
          conversationId={conversationId}
          isGroup={conv?.type === "group"}
          messages={bucket?.messages || []}
          conversationSetting={conv?.settings}
          loading={messagesLoading}
          hasMore={bucket?.hasMore}
          onLoadMore={loadMore}
          onReply={setReplyToMessage}
          onForward={setForwardMessage}
          onMentionClick={handleMentionClick}
          pinnedMessages={pinnedMessages}
        />

        <MessageInput
          conversationId={conversationId}
          conversation={conv}
          replyTo={replyToMessage}
          onCancelReply={() => setReplyToMessage(null)}
          canParticipate={canParticipate}
        />

        <ForwardMessageModal
          isOpen={!!forwardMessage}
          message={forwardMessage}
          onClose={() => setForwardMessage(null)}
        />

        {noAccessMsg && (
          <NoAccessToast message={noAccessMsg} onDismiss={() => setNoAccessMsg(null)} />
        )}
        {openingDM && <OpeningDMToast />}
      </div>
    </div>
  );
}