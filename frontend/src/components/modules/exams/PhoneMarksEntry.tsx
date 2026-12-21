import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Camera, CheckCircle2, Download, Eye, ImagePlus, Loader2, RefreshCw, Save, Search, Trash2, X } from "lucide-react";
import CameraCapture, { warmUpCamera } from "@/pages/chats/Message/CameraCapture";
import { resolveUploadUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

export type PhoneMarksRow = {
  id: string;
  name: string;
  /** Father's name, shown under the student's name. */
  father?: string;
  roll: string;
  /** Mark being typed ("" = not entered). */
  value: string;
  absent: boolean;
  /** Proof photo of the student's paper (uploaded image path). */
  paper?: string;
  uploading?: boolean;
  /** Saved on the server already (filters use this so rows don't jump while typing). */
  saved: boolean;
  savedAbsent: boolean;
};

type Filter = "all" | "todo" | "done" | "absent";

function initials(name: string) {
  return (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}

/**
 * Teacher phone marks entry (class tests and term exams): summary card, filters, one row per student
 * with a big mark box (capped at the paper total), an Absent button and a paper-photo upload.
 */
export default function PhoneMarksEntry({
  typeLabel,
  subject,
  line1,
  line2,
  total,
  rows,
  canEnter,
  saving,
  tabs,
  onChange,
  onToggleAbsent,
  onPickPaper,
  onClearPaper,
  onSave,
  published,
  onDownloadReport,
  downloadingReport = false,
}: {
  typeLabel: string;
  subject: string;
  line1: string;
  line2: string;
  total: number;
  rows: PhoneMarksRow[];
  canEnter: boolean;
  saving: boolean;
  /** Optional subject switcher (term exams with more than one of the teacher's subjects). */
  tabs?: ReactNode;
  onChange: (id: string, value: string) => void;
  onToggleAbsent: (id: string) => void;
  onPickPaper: (id: string, file: File) => void;
  onClearPaper: (id: string) => void;
  onSave: () => void;
  /** Test results: true = parents can see them, false = waiting for admin to publish. */
  published?: boolean;
  /** Download the whole class's marks report for this test (PDF). */
  onDownloadReport?: () => void;
  downloadingReport?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const entered = rows.filter((r) => r.absent || r.value !== "").length;
  const absentNow = rows.filter((r) => r.absent).length;
  const pct = rows.length ? Math.round((entered / rows.length) * 100) : 0;
  const savedCount = rows.filter((r) => r.saved).length;
  const savedAbsent = rows.filter((r) => r.savedAbsent).length;
  const papers = rows.filter((r) => r.paper).length;

  const q = search.trim().toLowerCase();
  const list = rows
    .filter((r) => !q || `${r.name} ${r.roll}`.toLowerCase().includes(q))
    .filter((r) =>
      filter === "todo" ? !r.saved : filter === "done" ? r.saved && !r.savedAbsent : filter === "absent" ? r.savedAbsent : true,
    );

  const typed = (raw: string) => {
    const clean = raw.replace(/[^\d.]/g, "");
    const n = Number(clean);
    // Anything above the paper's total becomes the total.
    return clean !== "" && !Number.isNaN(n) && n > total ? String(total) : clean;
  };

  return (
    <div className="-mt-2 space-y-3">
      {tabs}
      <section className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#071958,#0739ac_62%,#0873ed)] p-4 text-white shadow-[0_10px_24px_#123f8238]">
        <span className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full border-[14px] border-white/10" />
        <span className="relative flex flex-wrap items-center gap-1.5">
          <span className="inline-flex rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide">{typeLabel}</span>
          {published === false ? (
            <span className="inline-flex rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-extrabold text-[#92400E]">Unapproved · waiting for admin</span>
          ) : published === true ? (
            <span className="inline-flex rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-extrabold text-[#166534]">Approved · parents can see</span>
          ) : null}
        </span>
        <h2 className="relative mt-2 text-[22px] font-extrabold leading-tight">{subject}</h2>
        {line1 ? <p className="relative mt-0.5 text-[13px] font-semibold text-white/85">{line1}</p> : null}
        <p className="relative mt-0.5 text-[12.5px] font-semibold text-white/70">{[line2, `Out of ${total} marks`].filter(Boolean).join(" · ")}</p>
        <div className="relative mt-3">
          <div className="flex items-center justify-between text-[12.5px] font-bold">
            <span>
              {entered}/{rows.length} entered{absentNow ? ` · ${absentNow} absent` : ""} · {papers} paper photo{papers === 1 ? "" : "s"}
            </span>
            <span>{pct}%</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        {onDownloadReport ? (
          <button
            type="button"
            onClick={onDownloadReport}
            disabled={downloadingReport}
            className="relative mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[14px] font-bold text-[#0739ac] shadow-sm disabled:opacity-60"
          >
            <Eye className="h-4 w-4" />
            {downloadingReport ? "Opening…" : "View Full Test Report PDF"}
          </button>
        ) : null}
      </section>

      {!canEnter ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[13px] font-semibold text-slate-600">You can view these marks but not change them.</p>
      ) : null}

      <label className="flex h-12 items-center gap-2 rounded-2xl border border-[#d7e6f5] bg-white px-4 shadow-[0_5px_12px_#194a8112]">
        <Search className="h-5 w-5 text-[#94A3B8]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or roll no…"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#94A3B8]"
        />
      </label>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Show">
        {(
          [
            ["all", `All (${rows.length})`],
            ["todo", `Not entered (${rows.length - savedCount})`],
            ["done", `Entered (${savedCount - savedAbsent})`],
            ["absent", `Absent (${savedAbsent})`],
          ] as const
        ).map(([k, label]) => (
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

      {list.length === 0 ? (
        <p className="rounded-[20px] bg-white px-4 py-8 text-center text-[14px] font-semibold text-[#64748B] shadow-sm">No students in this group.</p>
      ) : (
        <ul className="overflow-hidden rounded-[22px] border border-[#E2E8F0] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.05)]" aria-label="Students">
          {list.map((r, i) => {
            const done = r.absent || r.value !== "";
            return (
              <li key={r.id} className={cn("px-3.5 py-3", i > 0 && "border-t border-[#EEF2F6]", done && "bg-[#F0FDF4]")}>
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold",
                      r.absent ? "bg-[#F1F5F9] text-[#64748B]" : done ? "bg-[#16A34A] text-white" : "bg-[#EFF6FF] text-[#0867cc]",
                    )}
                  >
                    {done && !r.absent ? <CheckCircle2 className="h-5 w-5" /> : initials(r.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words leading-snug text-[15px] font-extrabold text-[#08215a]">{r.name}</span>
                    {r.father ? <span className="block break-words leading-snug text-[12px] font-medium text-[#64748B]">Father: {r.father}</span> : null}
                    <span className="block truncate text-[12px] font-medium text-[#64748B]">{r.roll || "No roll no."}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {r.absent ? (
                      <span className="flex h-11 w-[84px] items-center justify-center rounded-xl bg-[#F1F5F9] text-[13px] font-bold text-[#64748B]">Absent</span>
                    ) : (
                      <label className="flex h-11 w-[84px] items-center rounded-xl border border-[#CBD5E1] bg-white px-2 focus-within:border-[#0867cc]">
                        <input
                          value={r.value}
                          onChange={(e) => onChange(r.id, typed(e.target.value))}
                          inputMode="decimal"
                          disabled={!canEnter}
                          aria-label={`Marks for ${r.name}`}
                          placeholder="—"
                          className="w-full min-w-0 bg-transparent text-right text-[17px] font-extrabold text-[#0F172A] outline-none"
                        />
                        <span className="pl-1 text-[12px] font-bold text-[#94A3B8]">/{total}</span>
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={!canEnter}
                      aria-pressed={r.absent}
                      aria-label={r.absent ? `Mark ${r.name} present` : `Mark ${r.name} absent`}
                      onClick={() => onToggleAbsent(r.id)}
                      className={cn(
                        "h-11 w-11 rounded-xl text-[13px] font-extrabold disabled:opacity-40",
                        r.absent ? "bg-[#E11D48] text-white" : "border border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48]",
                      )}
                    >
                      A
                    </button>
                  </span>
                </div>
                <PaperProof
                  name={r.name}
                  paper={r.paper}
                  uploading={r.uploading}
                  canEnter={canEnter}
                  onPick={(file) => onPickPaper(r.id, file)}
                  onClear={() => onClearPaper(r.id)}
                />
              </li>
            );
          })}
        </ul>
      )}

      {canEnter ? (
        <div className="sticky bottom-2 z-20">
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0867cc] text-[15px] font-bold text-white shadow-[0_10px_24px_#0867cc55] disabled:opacity-60"
          >
            <Save className="h-5 w-5" />
            {saving ? "Saving…" : `Save marks (${entered}/${rows.length})`}
          </button>
        </div>
      ) : null}
    </div>
  );
}


/** Paper proof for one student: Camera / Gallery buttons, then a thumbnail with View / Retake / Remove. */
function PaperProof({
  name,
  paper,
  uploading,
  canEnter,
  onPick,
  onClear,
}: {
  name: string;
  paper?: string;
  uploading?: boolean;
  canEnter: boolean;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const galleryRef = useRef<HTMLInputElement>(null);
  const fallbackCameraRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [viewing, setViewing] = useState(false);
  const src = paper ? resolveUploadUrl(paper) : "";
  const fromInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onPick(file);
  };

  return (
    <div className="mt-2.5 pl-[52px]" data-paper-proof>
      <input ref={galleryRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={fromInput} />
      <input ref={fallbackCameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={fromInput} />

      {uploading ? (
        <div className="flex h-12 items-center gap-2 rounded-xl border border-dashed border-[#93C5FD] bg-[#EFF6FF] px-3 text-[13px] font-semibold text-[#0867cc]">
          <Loader2 className="h-4 w-4 animate-spin" /> Uploading paper photo…
        </div>
      ) : src ? (
        <div className="-ml-[52px] flex items-center gap-2.5 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-1.5 pr-2">
          <button
            type="button"
            onClick={() => setViewing(true)}
            aria-label={`View ${name}'s paper`}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-[#BBF7D0]">
              <img src={src} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-[13.5px] font-extrabold text-[#15803D]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="truncate">Photo added</span>
              </span>
              <span className="block truncate text-[11.5px] font-medium text-[#64748B]">Tap to view</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setViewing(true)}
            aria-label="View paper photo"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[#0867cc] ring-1 ring-[#DBEAFE]"
          >
            <Eye className="h-4 w-4" />
          </button>
          {canEnter ? (
            <>
              <button
                type="button"
                onPointerDown={() => warmUpCamera()}
              onClick={() => setCameraOpen(true)}
                aria-label="Retake paper photo"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[#0867cc] ring-1 ring-[#DBEAFE]"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onClear}
                aria-label="Remove paper photo"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[#DC2626] ring-1 ring-[#FECACA]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          ) : null}
        </div>
      ) : canEnter ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onPointerDown={() => warmUpCamera()}
              onClick={() => setCameraOpen(true)}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0867cc] text-[13px] font-bold text-white shadow-[0_4px_10px_#0867cc33] active:scale-[0.98]"
          >
            <Camera className="h-4 w-4" /> Camera
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[13px] font-bold text-[#0867cc] active:scale-[0.98]"
          >
            <ImagePlus className="h-4 w-4" /> Gallery
          </button>
        </div>
      ) : (
        <p className="text-[12px] font-medium text-[#94A3B8]">No paper photo</p>
      )}

      <CameraCapture
        open={cameraOpen}
        title={`Photograph ${name}'s paper`}
        question="Use this photo?"
        confirmLabel="Use photo"
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => onPick(file)}
        onUnavailable={() => {
          setCameraOpen(false);
          fallbackCameraRef.current?.click();
        }}
      />

      {viewing && src
        ? createPortal(
            <div data-fullscreen className="fixed inset-0 z-[100] flex flex-col bg-black/95" role="dialog" aria-label="Paper photo" onClick={() => setViewing(false)}>
              <div className="flex items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
                <span className="truncate text-[15px] font-semibold">{name} · paper</span>
                <button type="button" aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-white/15">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex min-h-0 flex-1 items-center justify-center p-3">
                <img src={src} alt={`${name}'s paper`} className="max-h-full max-w-full rounded-lg object-contain" />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
