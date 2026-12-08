import { cn } from "@/lib/utils";

/** Students expected for a paper vs how many have marks entered (absent counts as entered). */
export type MarksProg = { expected: number; entered: number; absent: number; left: number };

/** Totals over papers: students entered/expected, subjects fully entered. */
export function sumProgress(list: (MarksProg | null | undefined)[]) {
  const tracked = list.filter((p): p is MarksProg => Boolean(p));
  const withStudents = tracked.filter((p) => p.expected > 0);
  const expected = tracked.reduce((n, p) => n + p.expected, 0);
  const entered = tracked.reduce((n, p) => n + Math.min(p.entered, p.expected), 0);
  return {
    tracked: tracked.length,
    papers: withStudents.length,
    papersDone: withStudents.filter((p) => p.left === 0).length,
    expected,
    entered,
    left: Math.max(0, expected - entered),
    absent: tracked.reduce((n, p) => n + p.absent, 0),
  };
}

function progressTone(entered: number, expected: number) {
  if (expected > 0 && entered >= expected) return { bar: "bg-emerald-500", text: "text-emerald-700" };
  if (entered > 0) return { bar: "bg-amber-500", text: "text-amber-700" };
  return { bar: "bg-slate-300", text: "text-slate-500" };
}

export function ProgressBar({ entered, expected }: { entered: number; expected: number }) {
  const pct = expected ? Math.round((entered / expected) * 100) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-all", progressTone(entered, expected).bar)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Table cell: students entered / expected over the given papers (one or many subjects). */
export function MarksProgressCell({ list, single = false }: { list: (MarksProg | null | undefined)[]; single?: boolean }) {
  const s = sumProgress(list);
  if (!s.tracked) return <span className="text-xs text-muted-foreground">Not published</span>;
  if (!s.expected) return <span className="text-xs text-muted-foreground">No students</span>;
  const pct = Math.round((s.entered / s.expected) * 100);
  const tone = progressTone(s.entered, s.expected);
  const done = s.left === 0;
  return (
    <div className="min-w-[150px] max-w-[200px] space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-[12px]">
        <span className="font-semibold text-slate-800">
          {s.entered}/{s.expected} students
        </span>
        <span className={cn("font-bold", tone.text)}>{pct}%</span>
      </div>
      <ProgressBar entered={s.entered} expected={s.expected} />
      <p className={cn("text-[11px]", done ? "font-semibold text-emerald-700" : "text-muted-foreground")}>
        {done
          ? single
            ? "All marks entered"
            : `All ${s.papers} subjects entered`
          : single
            ? `${s.left} left to enter`
            : `${s.left} left · ${s.papersDone}/${s.papers} subjects done`}
      </p>
    </div>
  );
}

/** True when a published paper still has students without marks. */
export function marksPending(p: MarksProg | null | undefined) {
  return Boolean(p && p.expected > 0 && p.left > 0);
}

/** Comma-separated subject names; subjects whose marks are not fully entered are written in red. */
export function SubjectNamesByMarks({
  items,
  className,
}: {
  items: { key: string; label: string; progress?: MarksProg | null }[];
  className?: string;
}) {
  if (!items.length) return <span className={className}>—</span>;
  return (
    <span className={className}>
      {items.map((it, i) => {
        const pending = marksPending(it.progress);
        return (
          <span key={it.key}>
            <span
              className={cn(pending && "font-semibold text-red-600")}
              title={pending ? `Marks not entered: ${it.progress!.left} of ${it.progress!.expected} students left` : undefined}
            >
              {it.label}
            </span>
            {i < items.length - 1 ? ", " : ""}
          </span>
        );
      })}
    </span>
  );
}
