import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GraduationCap, Inbox, Loader2, Mail, MessageSquare, Phone, Trash2 } from "lucide-react";
import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import FilterToolbar from "@/components/modules/FilterToolbar";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import PanelTitleBar from "@/components/modules/PanelTitleBar";
import PanelStatCard from "@/components/modules/PanelStatCard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateRangePickerField } from "@/components/ui/date-range-picker";
import { useToast } from "@/hooks/use-toast";
import { useSavedFilter, useSavedPair } from "@/hooks/useSavedFilter";
import {
  deleteInquiry,
  fetchInquiries,
  INQUIRIES_KEY,
  setInquiryStatus,
  type InquiryStatus,
  type WebsiteInquiry,
} from "@/lib/inquiryApi";
import { localDateYmd } from "@/lib/localDate";
import { matchesPanelSearch } from "@/lib/panelSearch";
import type { ModuleActionCaps } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const cardClass = "rounded-2xl border-0 bg-white shadow-sm ring-1 ring-black/[0.04]";
const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm";
const STATUS: Record<InquiryStatus, { label: string; chip: string }> = {
  new: { label: "New", chip: "bg-amber-100 text-amber-800" },
  contacted: { label: "Contacted", chip: "bg-sky-100 text-sky-800" },
  closed: { label: "Closed", chip: "bg-slate-100 text-slate-600" },
};

const formatWhen = (value: string) =>
  new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Admission applications and contact messages sent from the public website. */
export default function WebsiteInquiriesModule({ caps }: { caps: ModuleActionCaps }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useSavedFilter("inquiries", "search", "");
  const [kind, setKind] = useSavedFilter<"" | WebsiteInquiry["kind"]>("inquiries", "kind", "");
  const [status, setStatus] = useSavedFilter<"" | InquiryStatus>("inquiries", "status", "");
  /** Days the form was received, YYYY-MM-DD, both included. */
  const [dateFrom, dateTo, setDateRange] = useSavedPair("inquiries", "range", "", "");
  const [toDelete, setToDelete] = useState<WebsiteInquiry | null>(null);

  const { data: all = [], isLoading, error } = useQuery({
    queryKey: INQUIRIES_KEY,
    queryFn: fetchInquiries,
    refetchOnMount: "always",
  });

  const onError = (e: Error) => toast({ title: "Could not save", description: e.message, variant: "destructive" });
  const onSettled = () => void qc.invalidateQueries({ queryKey: INQUIRIES_KEY });
  const statusMut = useMutation({
    mutationFn: ({ id, next }: { id: string; next: InquiryStatus }) => setInquiryStatus(id, next),
    onSuccess: (_, { next }) => toast({ title: `Marked as ${STATUS[next].label.toLowerCase()}` }),
    onError,
    onSettled,
  });
  const deleteMut = useMutation({
    mutationFn: deleteInquiry,
    onSuccess: () => toast({ title: "Inquiry deleted" }),
    onError,
    onSettled,
  });

  const shown = useMemo(
    () =>
      all.filter((r) => {
        const day = localDateYmd(new Date(r.createdAt));
        return (
          (!dateFrom || day >= dateFrom) &&
          (!dateTo || day <= dateTo) &&
          (!kind || r.kind === kind) &&
          (!status || r.status === status) &&
          (!search.trim() || matchesPanelSearch(search, r.name, r.fatherName, r.program, r.phone, r.email, r.subject, r.message))
        );
      }),
    [all, kind, status, search, dateFrom, dateTo],
  );
  const count = (test: (r: WebsiteInquiry) => boolean) => (isLoading ? "…" : all.filter(test).length);

  return (
    <div className="space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <PanelTitleBar
        icon={Inbox}
        title="Website Inquiries"
        description="Admission applications and messages sent from the website. Reply and update the status."
        quote="A quick reply builds trust."
      />
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <PanelStatCard label="Waiting for a reply" value={count((r) => r.status === "new")} icon={Inbox} iconWrapClass="bg-amber-100" iconClass="text-amber-700" />
        <PanelStatCard label="Admission applications" value={count((r) => r.kind === "admission")} icon={GraduationCap} iconWrapClass="bg-emerald-100" iconClass="text-emerald-700" />
        <PanelStatCard label="Contact messages" value={count((r) => r.kind === "contact")} icon={MessageSquare} iconWrapClass="bg-sky-100" iconClass="text-sky-700" />
      </div>

      <Card className={cn(cardClass, "p-3 sm:p-4")}>
        <FilterToolbar>
          <DateRangePickerField from={dateFrom} to={dateTo} onChange={setDateRange} className="flex-auto gap-1.5 px-2.5" />
          <PanelSearchBar value={search} onChange={setSearch} placeholder="Search name, phone, class…" className="sm:min-w-[14rem] sm:max-w-md sm:flex-1" />
          <select aria-label="Type" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="">Applications and messages</option>
            <option value="admission">Admission applications</option>
            <option value="contact">Contact messages</option>
          </select>
          <select aria-label="Status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="">All statuses</option>
            {Object.entries(STATUS).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <ClearFiltersButton scope="inquiries" />
        </FilterToolbar>
      </Card>

      {isLoading ? (
        <Card className={cn(cardClass, "p-8 text-center text-sm text-muted-foreground")}>
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-primary" /> Loading inquiries…
        </Card>
      ) : error ? (
        <Card className={cn(cardClass, "p-6 text-center text-sm text-destructive")}>{(error as Error).message}</Card>
      ) : !shown.length ? (
        <Card className={cn(cardClass, "px-6 py-12 text-center")}>
          <p className="font-semibold text-[#1a2b4b]">{all.length ? "No inquiries match your filters" : "No inquiries yet"}</p>
          {!all.length ? (
            <p className="mt-1 text-sm text-muted-foreground">Forms sent from the website Admissions and Contact pages appear here.</p>
          ) : null}
        </Card>
      ) : null}

      <div className="space-y-3">
        {shown.map((r) => (
          <Card key={r._id} className={cn(cardClass, "p-4 sm:p-5")}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="break-words font-semibold text-[#1a2b4b]">{r.name}</h3>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                    {r.kind === "admission" ? "Admission" : "Message"}
                  </span>
                  <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS[r.status].chip)}>{STATUS[r.status].label}</span>
                </div>
                <p className="mt-1 break-words text-sm font-medium text-slate-700">
                  {r.kind === "admission" ? `${r.program} · Father: ${r.fatherName}` : r.subject}
                </p>
                {r.message ? <p className="mt-1.5 whitespace-pre-line break-words text-sm text-slate-600">{r.message}</p> : null}
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                  {r.phone ? (
                    <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1.5 text-primary hover:underline">
                      <Phone className="h-3.5 w-3.5" /> {r.phone}
                    </a>
                  ) : null}
                  <a href={`mailto:${r.email}`} className="inline-flex min-w-0 items-center gap-1.5 break-all text-primary hover:underline">
                    <Mail className="h-3.5 w-3.5 shrink-0" /> {r.email}
                  </a>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Received {formatWhen(r.createdAt)}
                  {r.handledAt ? ` · ${STATUS[r.status].label} by ${r.handledBy?.name || "staff"}, ${formatWhen(r.handledAt)}` : ""}
                </p>
              </div>
              {caps.canEdit || caps.canDelete ? (
                <div className="flex shrink-0 items-center gap-2">
                  {caps.canEdit ? (
                    <select
                      aria-label={`Status of ${r.name}`}
                      className={cn(selectClass, "h-9")}
                      value={r.status}
                      disabled={statusMut.isPending}
                      onChange={(e) => statusMut.mutate({ id: r._id, next: e.target.value as InquiryStatus })}
                    >
                      {Object.entries(STATUS).map(([value, { label }]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  {caps.canDelete ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9 text-red-600 hover:bg-red-50 hover:text-red-700"
                      aria-label={`Delete inquiry from ${r.name}`}
                      title="Delete"
                      onClick={() => setToDelete(r)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>
        ))}
      </div>

      <AlertDialog open={Boolean(toDelete)} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this inquiry?</AlertDialogTitle>
            <AlertDialogDescription>
              The {toDelete?.kind === "admission" ? "application" : "message"} from {toDelete?.name} will be deleted. This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                if (toDelete) deleteMut.mutate(toDelete._id);
                setToDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
