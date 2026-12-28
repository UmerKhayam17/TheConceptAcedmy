import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { AUTO_BACKUP_KEY, downloadAutoBackup, fetchAutoBackup } from "@/lib/backupApi";
import { cn } from "@/lib/utils";

const FIRST_COPIES = 5;

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
/** "02:00" → "2:00 AM" */
const formatTime = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

/** Status and files of the automatic daily backup. */
export default function AutoBackupCard() {
  const { toast } = useToast();
  const [downloading, setDownloading] = useState("");
  const [showAll, setShowAll] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: AUTO_BACKUP_KEY,
    queryFn: fetchAutoBackup,
    refetchOnMount: "always",
    refetchInterval: 60_000,
  });

  const download = async (name: string) => {
    setDownloading(name);
    try {
      await downloadAutoBackup(name);
      toast({ title: "Backup downloaded", description: name });
    } catch (err) {
      toast({ title: "Download failed", description: (err as Error).message, variant: "destructive" });
    } finally {
      setDownloading("");
    }
  };

  const copies = data?.copies ?? [];
  return (
    <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-black/[0.04]">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
          <CalendarClock className="h-5 w-5" strokeWidth={2.25} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#1a2b4b]">Automatic daily backup</h3>
            {data ? (
              <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", data.enabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600")}>
                {data.enabled ? "On" : "Off"}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm leading-snug text-slate-500">
            {data && !data.enabled
              ? "Automatic backups are switched off on this server."
              : data
                ? `Runs every day at ${formatTime(data.time)}, or as soon as the server is on after that. All records, photos and files are included. The newest ${data.keep} copies are kept.`
                : isLoading
                  ? "Loading…"
                  : (error as Error | null)?.message}
          </p>
        </div>
      </div>

      {data?.problem ? (
        <div role="alert" className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="min-w-0 break-words">
            {data.problem.message} <span className="text-amber-700">({formatWhen(data.problem.at)})</span>
          </p>
        </div>
      ) : null}

      {data ? (
        <p className="mt-4 text-sm text-slate-600">
          {data.lastSuccess ? (
            <>
              Last backup: <strong className="font-semibold text-[#1a2b4b]">{formatWhen(data.lastSuccess.at)}</strong>
              {` · ${data.lastSuccess.records.toLocaleString()} records · ${data.lastSuccess.files.toLocaleString()} files`}
            </>
          ) : (
            "No automatic backup has been made yet."
          )}
        </p>
      ) : null}

      {copies.length ? (
        <ul className="mt-3 divide-y rounded-lg border border-slate-200">
          {(showAll ? copies : copies.slice(0, FIRST_COPIES)).map((c) => (
            <li key={c.name} className="flex items-center gap-3 px-3.5 py-2">
              <div className="min-w-0 flex-1 text-sm">
                <span className="font-medium text-[#1a2b4b]">{formatWhen(c.createdAt)}</span>
                <span className="ml-2 text-xs text-slate-500">{formatMb(c.bytes)}</span>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 shrink-0 gap-1.5"
                aria-label={`Download backup of ${formatWhen(c.createdAt)}`}
                disabled={Boolean(downloading)}
                onClick={() => void download(c.name)}
              >
                {downloading === c.name ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                Download
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {copies.length > FIRST_COPIES ? (
        <Button variant="link" size="sm" className="mt-1 h-8 px-0" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show fewer" : `Show all ${copies.length} copies`}
        </Button>
      ) : null}
    </section>
  );
}
