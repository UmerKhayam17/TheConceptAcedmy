/** Student attendance colours — shared by the desktop page and the teacher phone app. */

export const MARK_BUTTONS = [
  {
    status: "present" as const,
    label: "P",
    on: "!border-primary !bg-primary !text-primary-foreground hover:!bg-primary",
    off: "!border-primary !bg-transparent !text-primary hover:!bg-primary hover:!text-primary-foreground",
  },
  {
    status: "late" as const,
    label: "Late",
    on: "border-amber-500 bg-amber-500 text-white shadow-sm hover:bg-amber-600",
    off: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
  },
  {
    status: "absent" as const,
    label: "A",
    on: "border-rose-600 bg-rose-600 text-white shadow-sm hover:bg-rose-700",
    off: "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100",
  },
  {
    status: "leave" as const,
    label: "L",
    on: "border-sky-600 bg-sky-600 text-white shadow-sm hover:bg-sky-700",
    off: "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100",
  },
];

export function statusBadgeClass(status: string) {
  if (status === "present") return "border-primary/20 bg-primary/10 text-primary";
  if (status === "late") return "border-amber-200 bg-amber-100 text-amber-800";
  if (status === "holiday") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "off") return "border-slate-200 bg-slate-100 text-slate-600";
  if (status === "absent") return "border-rose-200 bg-rose-100 text-rose-800";
  if (status === "leave") return "border-sky-200 bg-sky-100 text-sky-800";
  return "border-border bg-muted text-muted-foreground";
}

export function statusDotClass(status: string) {
  if (status === "present") return "bg-primary";
  if (status === "late") return "bg-amber-500";
  if (status === "holiday") return "bg-emerald-500";
  if (status === "off") return "bg-slate-400";
  if (status === "absent") return "bg-rose-600";
  if (status === "leave") return "bg-sky-600";
  return "bg-muted-foreground";
}

