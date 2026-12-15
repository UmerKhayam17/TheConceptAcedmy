import { ArrowLeft } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useIsAdminPanel, useOneStepBack } from "@/hooks/useOneStepBack";
import { cn } from "@/lib/utils";

const SUB_WORDS = new Set(["test", "exam", "edit", "view", "detail", "details", "marks", "entry", "users"]);

/** The list page above a detail page: `/…/report-card/test/<id>` → `/…/report-card`. */
function parentPath(pathname: string) {
  const parts = pathname.replace(/\/+$/, "").split("/");
  parts.pop();
  while (parts.length > 3 && SUB_WORDS.has(parts[parts.length - 1])) parts.pop();
  return parts.join("/") || "/panel/admin";
}

/** Admin-side "← Back" button for detail pages. Renders nothing outside /panel/admin. */
export default function AdminBackButton({
  fallback,
  label = "Back",
  className,
}: {
  /** Where to go when there is no previous page. Defaults to the list page above this one. */
  fallback?: string;
  label?: string;
  className?: string;
}) {
  const isAdmin = useIsAdminPanel();
  const { pathname } = useLocation();
  const goBack = useOneStepBack(fallback || parentPath(pathname));
  if (!isAdmin) return null;
  return (
    <button
      type="button"
      onClick={goBack}
      title="Go back one step"
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        className,
      )}
    >
      <ArrowLeft className="h-4 w-4" />
      {label}
    </button>
  );
}
