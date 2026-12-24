import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSavedFilterScope } from "@/hooks/useSavedFilter";
import { cn } from "@/lib/utils";

/** Shown only while a saved filter of `scope` is on; resets that page's filters to their defaults. */
export default function ClearFiltersButton({
  scope,
  className,
  onCleared,
}: {
  scope: string;
  className?: string;
  onCleared?: () => void;
}) {
  const { active, clear } = useSavedFilterScope(scope);
  if (!active) return null;
  return (
    <Button
      type="button"
      variant="outline"
      className={cn("h-10 shrink-0 gap-1.5", className)}
      onClick={() => {
        clear();
        onCleared?.();
      }}
    >
      <X className="h-4 w-4" /> Clear filters
    </Button>
  );
}
