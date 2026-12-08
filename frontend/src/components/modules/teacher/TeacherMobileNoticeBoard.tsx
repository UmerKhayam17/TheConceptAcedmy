import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Megaphone, Pin, Plus, Search, Send, Trash2, UserRound, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import type { ModuleActionCaps } from "@/lib/permissions";
import {
  createAnnouncement,
  deleteAnnouncement,
  fetchAnnouncements,
  type Announcement,
  type AnnouncementAudience,
} from "@/lib/announcementApi";
import { cn } from "@/lib/utils";

type Filter = "all" | "everyone" | "teachers" | "parents" | "mine";

const AUDIENCE: Record<AnnouncementAudience, { label: string; cls: string }> = {
  all: { label: "Everyone", cls: "bg-[#DBEAFE] text-[#0867cc]" },
  teachers: { label: "Teachers", cls: "bg-[#EDE9FE] text-[#6D28D9]" },
  parents: { label: "Parents", cls: "bg-[#DCFCE7] text-[#15803D]" },
  class: { label: "Class", cls: "bg-[#FEF3C7] text-[#B45309]" },
  section: { label: "Section", cls: "bg-[#FEF3C7] text-[#B45309]" },
};
const POST_AUDIENCES: { value: AnnouncementAudience; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "teachers", label: "Teachers" },
  { value: "parents", label: "Parents" },
];

const when = (a: Announcement) => new Date(a.publishedAt || a.createdAt);
const authorOf = (a: Announcement) => (a.createdBy && typeof a.createdBy === "object" ? a.createdBy : null);

function dayLabel(d: Date) {
  const today = new Date();
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  const same = (x: Date, z: Date) => x.toDateString() === z.toDateString();
  if (same(d, today)) return "Today";
  if (same(d, y)) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
function timeLabel(d: Date) {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function Composer({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<AnnouncementAudience>("all");
  const publish = useMutation({
    mutationFn: () => createAnnouncement({ title: title.trim(), body: body.trim(), targetAudience: audience }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["announcements"] });
      toast({ title: "Notice published", description: `Sent to ${AUDIENCE[audience].label.toLowerCase()}.` });
      onClose();
    },
    onError: (e: Error) => toast({ title: "Could not publish", description: e.message, variant: "destructive" }),
  });
  const ready = title.trim().length >= 3 && body.trim().length >= 3;

  return (
    <div className="fixed inset-0 z-[80] flex items-end bg-[#4B5563]/45" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Post a notice"
        data-fullscreen
        className="max-h-[90dvh] w-full overflow-y-auto rounded-t-[28px] bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_40px_rgba(15,23,42,0.12)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-[#E5E7EB]" />
        <div className="flex items-center justify-between pb-3 pt-4">
          <h2 className="text-[20px] font-extrabold text-[#102A43]">Post a notice</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-[#F1F5F9] text-[#64748B]">
            <X className="h-4 w-4" strokeWidth={2.25} />
          </button>
        </div>

        <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-[#94A3B8]">Send to</p>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#EEF2F7] p-1" role="radiogroup" aria-label="Audience">
          {POST_AUDIENCES.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={audience === o.value}
              onClick={() => setAudience(o.value)}
              className={cn("h-10 rounded-xl text-[14px] font-bold", audience === o.value ? "bg-white text-[#0867cc] shadow-sm" : "text-[#64748B]")}
            >
              {o.label}
            </button>
          ))}
        </div>

        <label className="mt-4 block">
          <span className="mb-1.5 block text-[12px] font-bold uppercase tracking-wide text-[#94A3B8]">Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={150}
            placeholder="e.g. Chemistry test moved to Thursday"
            className="h-12 w-full rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 text-[15px] outline-none focus:border-[#0867cc] focus:bg-white"
          />
        </label>
        <label className="mt-3 block">
          <span className="mb-1.5 flex items-center justify-between text-[12px] font-bold uppercase tracking-wide text-[#94A3B8]">
            Message <span className="normal-case tracking-normal">{body.length}/2000</span>
          </span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2000}
            rows={5}
            placeholder="Write the details for students and parents…"
            className="w-full resize-none rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-[15px] leading-6 outline-none focus:border-[#0867cc] focus:bg-white"
          />
        </label>

        <button
          type="button"
          disabled={!ready || publish.isPending}
          onClick={() => publish.mutate()}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0867cc] text-[15px] font-bold text-white shadow-[0_8px_18px_#0867cc40] disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {publish.isPending ? "Publishing…" : "Publish notice"}
        </button>
      </div>
    </div>
  );
}

function Detail({
  item,
  mine,
  canDelete,
  onClose,
}: {
  item: Announcement;
  mine: boolean;
  canDelete: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [confirm, setConfirm] = useState(false);
  const del = useMutation({
    mutationFn: () => deleteAnnouncement(item._id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["announcements"] });
      toast({ title: "Notice deleted" });
      onClose();
    },
    onError: (e: Error) => toast({ title: "Could not delete", description: e.message, variant: "destructive" }),
  });
  const aud = AUDIENCE[item.targetAudience] || AUDIENCE.all;
  const d = when(item);
  return (
    <div className="fixed inset-0 z-[80] flex items-end bg-[#4B5563]/45" onClick={onClose}>
      <div
        role="dialog"
        aria-label={item.title}
        data-fullscreen
        className="max-h-[85dvh] w-full overflow-y-auto rounded-t-[28px] bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(15,23,42,0.12)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[#E5E7EB]" />
        <div className="flex items-start justify-between gap-3 px-5 pb-1 pt-4">
          <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide", aud.cls)}>{aud.label}</span>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-[#F1F5F9] text-[#64748B]">
            <X className="h-4 w-4" strokeWidth={2.25} />
          </button>
        </div>
        <h2 className="px-5 text-[21px] font-extrabold leading-tight text-[#102A43]">{item.title}</h2>
        <p className="mt-1 px-5 text-[13px] font-semibold text-[#94A3B8]">
          {dayLabel(d)} · {timeLabel(d)} · {mine ? "Posted by you" : authorOf(item)?.name || "School"}
        </p>
        <p className="whitespace-pre-wrap px-5 py-4 text-[15px] leading-6 text-[#334155]">{item.body || "—"}</p>
        {(item.attachments || []).filter((f) => f.url).length ? (
          <div className="grid grid-cols-2 gap-2 px-5 pb-4">
            {(item.attachments || [])
              .filter((f) => f.url)
              .map((f) => (
                <a key={f.url} href={f.url} target="_blank" rel="noreferrer" className="truncate rounded-xl bg-[#F1F5F9] px-3 py-2.5 text-[13px] font-semibold text-[#0867cc]">
                  {f.name || "Attachment"}
                </a>
              ))}
          </div>
        ) : null}
        {mine && canDelete ? (
          <div className="px-5">
            <button
              type="button"
              disabled={del.isPending}
              onClick={() => (confirm ? del.mutate() : setConfirm(true))}
              className={cn(
                "flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-bold disabled:opacity-60",
                confirm ? "bg-[#DC2626] text-white" : "border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]",
              )}
            >
              <Trash2 className="h-4 w-4" />
              {del.isPending ? "Deleting…" : confirm ? "Tap again to delete" : "Delete this notice"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Teacher phone Notice Board — filters, notices grouped by day, post & read in bottom sheets. */
export default function TeacherMobileNoticeBoard({ caps }: { caps: ModuleActionCaps }) {
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [composing, setComposing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: list = [], isLoading } = useQuery({
    queryKey: ["announcements", "all"],
    queryFn: () => fetchAnnouncements(),
  });

  const myId = String(user?.id || "");
  const isMine = (a: Announcement) => String(authorOf(a)?._id || "") === myId;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...list]
      .filter((a) => {
        if (filter === "everyone" && a.targetAudience !== "all") return false;
        if (filter === "teachers" && a.targetAudience !== "teachers") return false;
        if (filter === "parents" && a.targetAudience !== "parents") return false;
        if (filter === "mine" && !isMine(a)) return false;
        return !q || `${a.title} ${a.body}`.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || when(b).getTime() - when(a).getTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, filter, search, myId]);

  const groups = useMemo(() => {
    const out: { label: string; items: Announcement[] }[] = [];
    visible.forEach((a) => {
      const label = a.isPinned ? "Pinned" : dayLabel(when(a));
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(a);
      else out.push({ label, items: [a] });
    });
    return out;
  }, [visible]);

  const open = list.find((a) => a._id === openId) || null;
  const recent = (a: Announcement) => Date.now() - when(a).getTime() < 2 * 86400000;
  const chips: [Filter, string][] = [
    ["all", "All"],
    ["everyone", "Everyone"],
    ["teachers", "Teachers"],
    ["parents", "Parents"],
    ["mine", "Posted by me"],
  ];

  return (
    <div className="space-y-3.5 px-4 py-4">
      {caps.canCreate ? (
        <button
          type="button"
          onClick={() => setComposing(true)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0867cc] text-[15px] font-bold text-white shadow-[0_8px_18px_#0867cc40]"
        >
          <Plus className="h-5 w-5" /> Post a notice
        </button>
      ) : null}

      <label className="flex h-12 items-center gap-2 rounded-2xl border border-[#d7e6f5] bg-white px-4 shadow-[0_5px_12px_#194a8112]">
        <Search className="h-5 w-5 text-[#94A3B8]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notices…"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#94A3B8]"
        />
      </label>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Filter">
        {chips.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
            className={cn(
              "h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold",
              filter === k ? "bg-[#0867cc] text-white" : "border border-[#E2E8F0] bg-white text-[#64748B]",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-[20px] bg-white" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-[20px] bg-white px-4 py-10 text-center shadow-sm">
          <Megaphone className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-2 text-[15px] font-extrabold text-[#08215a]">{search || filter !== "all" ? "No notices match" : "No notices yet"}</p>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            {caps.canCreate && !search && filter === "all" ? "Tap “Post a notice” to share news with your classes." : "Try another filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-4 border-l-2 border-[#DBEAFE] pl-4" aria-label="Notices">
          {groups.map((g) => (
            <section key={g.label}>
              <div className="relative mb-2.5 flex items-center">
                <span className="absolute -left-[22px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[#0867cc] ring-[3px] ring-[#E6F4FA]" />
                <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#0867cc] shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
                  {g.label === "Pinned" ? <Pin className="h-3.5 w-3.5" /> : <CalendarDays className="h-3.5 w-3.5" strokeWidth={2.25} />}
                  {g.label}
                </span>
              </div>
              <div className="space-y-2.5">
                {g.items.map((a) => {
                  const aud = AUDIENCE[a.targetAudience] || AUDIENCE.all;
                  const mine = isMine(a);
                  return (
                    <button
                      key={a._id}
                      type="button"
                      onClick={() => setOpenId(a._id)}
                      className="block w-full rounded-[20px] bg-white px-4 py-3.5 text-left shadow-[0_6px_18px_rgba(15,23,42,0.06)] active:bg-[#F8FAFC]"
                    >
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className={cn("rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide", aud.cls)}>{aud.label}</span>
                        {recent(a) ? <span className="rounded-full bg-[#F04444] px-2 py-0.5 text-[10.5px] font-extrabold text-white">NEW</span> : null}
                        <span className="ml-auto text-[12px] font-semibold text-[#94A3B8]">{timeLabel(when(a))}</span>
                      </span>
                      <span className="mt-2 block text-[17px] font-extrabold leading-tight text-[#102A43]">{a.title || "Notice"}</span>
                      <span className="mt-1 line-clamp-3 block text-[14px] leading-5 text-[#64748B]">{a.body}</span>
                      <span className="mt-2.5 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-[12.5px] font-semibold">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-[#475569]">
                          <UserRound className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{mine ? "Posted by you" : authorOf(a)?.name || "School"}</span>
                        </span>
                        <span className="shrink-0 text-[#0867cc]">Read more</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {composing ? <Composer onClose={() => setComposing(false)} /> : null}
      {open ? <Detail item={open} mine={isMine(open)} canDelete={caps.canDelete} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}
