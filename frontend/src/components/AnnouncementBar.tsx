import { useTopAchievements } from "@/hooks/useAchievers";
import { BookOpenCheck, GraduationCap, School, Smartphone, Trophy, type LucideIcon } from "lucide-react";

type Item = { icon: LucideIcon; text: string };

/** No dates here, so the bar does not go out of date. */
const items: Item[] = [
  { icon: GraduationCap, text: "Admissions Open: Classes 9 to 12, MDCAT and ECAT" },
  { icon: BookOpenCheck, text: "Crash Program: Revision and Test Series for Board Exams" },
  { icon: Smartphone, text: "Attendance and Results Online for Parents" },
  { icon: School, text: "The Concept School and College: Coming Soon" },
];

const Row = ({ items, ariaHidden = false }: { items: Item[]; ariaHidden?: boolean }) => (
  <div
    aria-hidden={ariaHidden}
    className="flex shrink-0 items-center gap-12 px-6"
  >
    {items.map(({ icon: Icon, text }, i) => (
      <span key={i} className="flex items-center gap-2 text-xs md:text-sm font-medium whitespace-nowrap">
        <Icon className="h-4 w-4 text-accent" />
        <span>{text}</span>
        <span className="text-accent/70 ml-8">•</span>
      </span>
    ))}
  </div>
);

const AnnouncementBar = () => {
  const { positionText } = useTopAchievements();
  const shown = positionText ? [items[0], { icon: Trophy, text: positionText }, ...items.slice(1)] : items;
  return (
  <div className="bg-primary text-primary-foreground border-b border-primary-glow/40">
    <div className="relative overflow-hidden mask-fade-x">
      <div className="flex w-max animate-marquee py-2.5">
        <Row items={shown} />
        <Row items={shown} ariaHidden />
      </div>
    </div>
  </div>
  );
};

export default AnnouncementBar;
