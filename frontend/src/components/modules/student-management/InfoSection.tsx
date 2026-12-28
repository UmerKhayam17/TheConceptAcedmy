import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type InfoItem = { icon: LucideIcon; iconClass?: string; label: string; value: ReactNode } | null | false;

/** Navy title bar + 3 columns of icon / label / value, faded icon on the right (student and leave detail pages). */
export default function InfoSection({
  title,
  icon: Icon,
  watermark: Watermark,
  columns,
  extra,
}: {
  title: ReactNode;
  icon: LucideIcon;
  watermark: LucideIcon;
  columns: InfoItem[][];
  extra?: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 bg-primary px-4 py-2 text-primary-foreground">
        <Icon className="h-4 w-4 shrink-0" />
        <h3 className="text-[14.5px] font-bold">{title}</h3>
      </div>
      <div className="relative bg-gradient-to-r from-white via-white to-[#e8effa] px-4 py-3 pr-4 sm:pr-28">
        <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {columns.map((col, ci) => (
            <div key={ci} className="space-y-2.5">
              {col.filter(Boolean).map((it) => {
                const item = it as Exclude<InfoItem, null | false>;
                const empty = item.value === undefined || item.value === null || item.value === "";
                return (
                  <div key={item.label} className="flex items-start gap-2.5">
                    <item.icon className={cn("mt-0.5 h-4 w-4 shrink-0", item.iconClass || "text-[#2a4a7f]")} />
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                      <p className="break-words text-[13.5px] font-bold text-[#10244A]">{empty ? "—" : item.value}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {extra}
        <Watermark
          aria-hidden
          strokeWidth={1.2}
          className="pointer-events-none absolute right-6 top-1/2 hidden h-16 w-16 -translate-y-1/2 text-[#5b7fc0]/60 sm:block"
        />
      </div>
    </section>
  );
}
