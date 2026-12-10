/**
 * Staff chat: shown on the right when no conversation is open.
 */
import React from "react";
import { MessagesSquare, ShieldCheck, Users, UserRound } from "lucide-react";

export default function EmptyChatPlaceholder() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-[#F4F7FB] px-6">
      <div className="flex max-w-md flex-col items-center text-center">
        <span className="grid h-20 w-20 place-items-center rounded-[26px] bg-[linear-gradient(135deg,#0739ac,#0867cc_60%,#2F8CF0)] text-white shadow-[0_12px_28px_#0867cc40]">
          <MessagesSquare className="h-9 w-9" />
        </span>
        <h3 className="mt-5 text-[24px] font-extrabold tracking-tight text-[#0F2A4A]">Academy Messages</h3>
        <p className="mt-1.5 text-[14px] leading-6 text-[#5B6B7F]">
          Choose a conversation on the left, or start a new chat with a teacher, staff member or parent.
        </p>
        <div className="mt-6 grid w-full grid-cols-2 gap-3 text-left">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("chat:new-chat"))}
            className="rounded-2xl border border-[#E3EAF3] bg-white p-3.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#BFD6F5] hover:shadow-md"
          >
            <UserRound className="h-5 w-5 text-[#0867cc]" />
            <p className="mt-2 text-[13.5px] font-bold text-[#0F2A4A]">New chat</p>
            <p className="text-[12px] leading-5 text-[#6B7A8D]">Message one person directly.</p>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("chat:new-group"))}
            className="rounded-2xl border border-[#E3EAF3] bg-white p-3.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#BFD6F5] hover:shadow-md"
          >
            <Users className="h-5 w-5 text-[#0867cc]" />
            <p className="mt-2 text-[13.5px] font-bold text-[#0F2A4A]">New group</p>
            <p className="text-[12px] leading-5 text-[#6B7A8D]">Add a whole class, its teachers and parents.</p>
          </button>
        </div>
        <p className="mt-5 flex items-center gap-1.5 text-[12px] text-[#7A8899]">
          <ShieldCheck className="h-3.5 w-3.5" /> Only the members of a conversation can see its messages.
        </p>
      </div>
    </div>
  );
}
