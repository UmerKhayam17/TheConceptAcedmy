import { useQuery } from "@tanstack/react-query";
import { ACHIEVER_CATEGORIES, fetchPublicAchievers, PUBLIC_ACHIEVERS_KEY } from "@/lib/achieverApi";

/** Achievers shown on the website, best results first. */
export const usePublicAchievers = () =>
  useQuery({ queryKey: PUBLIC_ACHIEVERS_KEY, queryFn: fetchPublicAchievers, refetchOnMount: "always" });

/** Best position holder and best class result, for the Home page and the top bar. */
export function useTopAchievements() {
  const { data = [] } = usePublicAchievers();
  const position = data.find((s) => s.category === "position" && s.result);
  const best = data
    .filter((s) => s.category.startsWith("class") && /^[\d.]+\s*%$/.test(s.result))
    .reduce<(typeof data)[number] | undefined>((top, s) => (!top || parseFloat(s.result) > parseFloat(top.result) ? s : top), undefined);
  return {
    position,
    /** "2nd Position in FBISE SSC Exams 2023-24" */
    positionText: position ? [position.result, position.note].filter(Boolean).join(" in ") : "",
    bestClass: best ? { result: best.result, className: ACHIEVER_CATEGORIES[best.category] } : undefined,
  };
}
