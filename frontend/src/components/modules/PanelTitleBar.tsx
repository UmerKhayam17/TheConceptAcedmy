import type { LucideIcon } from "lucide-react";

/** Title bar at the top of a panel page: icon, title, description and a short quote. */
export default function PanelTitleBar({
  icon: Icon,
  title,
  description,
  quote,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  quote: string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-white px-4 py-3 shadow-sm ring-1 ring-black/[0.04] sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary">
          <Icon className="h-5 w-5 text-primary-foreground" strokeWidth={2.25} />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-tight tracking-tight text-[#1a2b4b] sm:text-xl">{title}</h2>
          <p className="mt-0.5 max-w-md text-xs leading-snug text-slate-500 sm:text-sm">{description}</p>
        </div>
      </div>
      <div className="max-w-[14rem] shrink-0 rounded-lg bg-primary/10 px-3 py-2">
        <p className="text-xs italic leading-snug text-[#1a2b4b]/80 sm:text-sm">
          <span className="mr-1 font-serif text-base not-italic leading-none text-primary">&ldquo;</span>
          {quote}
          <span className="ml-0.5 font-serif text-base not-italic leading-none text-primary">&rdquo;</span>
        </p>
      </div>
    </div>
  );
}
