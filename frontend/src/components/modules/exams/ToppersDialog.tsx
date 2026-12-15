import { useEffect, useState } from "react";
import { FileSpreadsheet, FileText, Loader2, Printer, Trophy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type ToppersFormat = "pdf" | "excel";

const MAX_POSITIONS = 50;
const QUICK = ["3", "5", "10", "all"] as const;

// Modal frame — same as the Student Fee Details / Create exam modals (navy header, white ×).
const shellClass = cn(
  "flex w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-full sm:p-0 max-h-[94dvh] sm:max-w-[30rem]",
  "[&>button]:right-5 [&>button]:top-5 [&>button]:text-primary-foreground [&>button]:opacity-100 [&>button]:hover:text-primary-foreground",
);

/**
 * Ask how many positions to list (class + each section), and PDF or Excel, then print.
 * `positions` is "1"…"50" or "all".
 */
export default function ToppersDialog({
  open,
  onOpenChange,
  title,
  busy,
  onPrint,
  choices,
  section,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** e.g. "Test 1 · 9th" — shown under the heading. */
  title?: string;
  busy: boolean;
  onPrint: (
    positions: string,
    format: ToppersFormat,
    opts: { sectionId?: string; choice?: string },
  ) => void;
  /** List page: pick which test / exam of the class (value is passed back as `choice`). */
  choices?: { value: string; label: string }[];
  /** Opened from one section: offer "All sections" or "This section only". */
  section?: { id: string; name: string };
}) {
  const [count, setCount] = useState("3");
  const [all, setAll] = useState(false);
  const [format, setFormat] = useState<ToppersFormat>("pdf");
  const [scope, setScope] = useState<"all" | "section">("all");
  const [choice, setChoice] = useState("");

  useEffect(() => {
    if (open) {
      setCount((c) => c || "3");
      setScope("all");
      setChoice((c) => (choices?.some((x) => x.value === c) ? c : choices?.[0]?.value || ""));
    }
  }, [open, choices]);

  const n = Number(count);
  const valid =
    (all || (Number.isInteger(n) && n >= 1 && n <= MAX_POSITIONS)) && (!choices || Boolean(choice));
  const positions = all ? "all" : String(n);

  const pickQuick = (q: (typeof QUICK)[number]) => {
    if (q === "all") {
      setAll(true);
    } else {
      setAll(false);
      setCount(q);
    }
  };

  const submit = () => {
    if (!valid || busy) return;
    onPrint(positions, format, {
      sectionId: section && scope === "section" ? section.id : undefined,
      choice: choices ? choice : undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={shellClass}>
        <DialogHeader className="shrink-0 space-y-1 bg-primary px-6 py-4 pr-12 text-left text-primary-foreground">
          <DialogTitle className="flex items-center gap-3 text-xl font-semibold text-primary-foreground">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-foreground/15">
              <Trophy className="h-5 w-5" />
            </span>
            Toppers list
          </DialogTitle>
          <DialogDescription className="pl-12 text-primary-foreground/80">
            {title ? `${title.replace(/\s*[—–]\s*/g, " · ")} · ` : ""}
            {section && scope === "section" ? `Section ${section.name} toppers.` : "class toppers and section-wise toppers."}
          </DialogDescription>
        </DialogHeader>

        <form
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/30 px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="space-y-4">
            {choices ? (
              <section className="space-y-2 rounded-md border bg-background p-4">
                <Label htmlFor="toppers-target" className="text-sm font-semibold text-primary">
                  Test or exam
                </Label>
                <select
                  id="toppers-target"
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  value={choice}
                  onChange={(e) => setChoice(e.target.value)}
                >
                  {choices.length === 0 ? <option value="">No tests or exams for this class</option> : null}
                  {choices.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </section>
            ) : null}

            {section ? (
              <section className="space-y-3 rounded-md border bg-background p-4">
                <p className="text-sm font-semibold text-primary">Toppers of</p>
                <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Toppers of">
                  {(
                    [
                      ["all", "All sections", "Class toppers + each section"],
                      ["section", `Section ${section.name} only`, "Just this section"],
                    ] as const
                  ).map(([value, label, hint]) => {
                    const on = scope === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setScope(value)}
                        className={cn(
                          "rounded-lg border p-3 text-left transition-colors",
                          on ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-input hover:bg-muted/40",
                        )}
                      >
                        <span className="block text-sm font-semibold text-foreground">{label}</span>
                        <span className="block text-xs text-muted-foreground">{hint}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}

            <section className="space-y-3 rounded-md border bg-background p-4">
              <Label htmlFor="toppers-count" className="text-sm font-semibold text-primary">
                How many positions?
              </Label>
              <div className="flex items-center gap-3">
                <Input
                  id="toppers-count"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_POSITIONS}
                  value={all ? "" : count}
                  placeholder={all ? "All" : "e.g. 3"}
                  disabled={all}
                  autoFocus
                  onChange={(e) => {
                    setAll(false);
                    setCount(e.target.value.replace(/[^0-9]/g, "").slice(0, 2));
                  }}
                  className="h-11 w-28 text-center text-lg font-bold"
                />
                <p className="text-xs text-muted-foreground">
                  {all
                    ? "Every ranked student will be listed."
                    : valid
                      ? `Positions 1 to ${n}. Students on equal % share a position.`
                      : `Enter a number from 1 to ${MAX_POSITIONS}.`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Quick choices">
                {QUICK.map((q) => {
                  const on = q === "all" ? all : !all && count === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      aria-pressed={on}
                      onClick={() => pickQuick(q)}
                      className={cn(
                        "h-8 rounded-full border px-3 text-xs font-semibold transition-colors",
                        on
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-background text-foreground hover:bg-muted/50",
                      )}
                    >
                      {q === "all" ? "All positions" : `Top ${q}`}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3 rounded-md border bg-background p-4">
              <p className="text-sm font-semibold text-primary">Format</p>
              <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Format">
                {(
                  [
                    ["pdf", "PDF", "Print or save", FileText],
                    ["excel", "Excel", "One sheet per section", FileSpreadsheet],
                  ] as const
                ).map(([value, label, hint, Icon]) => {
                  const on = format === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setFormat(value)}
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors",
                        on ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-input hover:bg-muted/40",
                      )}
                    >
                      <span
                        className={cn(
                          "grid h-8 w-8 shrink-0 place-items-center rounded-md",
                          on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-foreground">{label}</span>
                        <span className="block text-xs text-muted-foreground">{hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </form>

        <DialogFooter className="shrink-0 flex-col gap-2 border-t bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full gap-2 border-primary text-primary hover:bg-primary/5 hover:text-primary sm:w-auto"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button type="button" className="h-10 w-full gap-2 sm:w-auto" disabled={!valid || busy} onClick={submit}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
            {busy ? "Preparing…" : format === "excel" ? "Download Excel" : "Print"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
