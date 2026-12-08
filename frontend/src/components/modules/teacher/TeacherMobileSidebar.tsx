import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  LogOut,
  Megaphone,
  NotebookPen,
  User,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { SheetClose } from "@/components/ui/sheet";
import type { SessionUser } from "@/lib/auth";
import { logout } from "@/lib/auth";
import { resolveUploadUrl } from "@/lib/api";
import {
  MenuCard,
  NavRow,
  RowDivider,
  SectionLabel,
} from "@/components/modules/parent/ParentMobileSidebar";
import { useTeacherNav } from "./useTeacherNav";

type Entry = { id: string; label?: string; Icon: LucideIcon };

const SECTIONS: { title: string; entries: Entry[] }[] = [
  {
    title: "Teaching",
    entries: [
      { id: "my-classes", Icon: BookOpen },
      { id: "my-students", Icon: UsersRound },
      { id: "my-subjects", Icon: GraduationCap },
      { id: "attendance", label: "Student Attendance", Icon: ClipboardCheck },
      { id: "timetable-mine", label: "My Timetable", Icon: CalendarClock },
      { id: "academic-calendar", Icon: CalendarRange },
    ],
  },
  {
    title: "Tests & Exams",
    entries: [
      { id: "class-tests", label: "Tests & Marks", Icon: NotebookPen },
      { id: "term-results", Icon: GraduationCap },
      { id: "date-sheet", label: "Date Sheet", Icon: FileText },
      { id: "report-card", Icon: FileText },
    ],
  },
  {
    title: "Communication",
    entries: [
      { id: "announcements", label: "Notice Board", Icon: Megaphone },
      { id: "parent-meetings", Icon: CalendarDays },
    ],
  },
  {
    title: "My Account",
    entries: [
      { id: "profile", label: "My Profile", Icon: User },
      { id: "staff-attendance", Icon: Clock },
    ],
  },
];

/** Teacher phone account menu — same look as the parent app menu. */
export default function TeacherMobileSidebar({ user, onClose }: { user: SessionUser; onClose: () => void }) {
  const nav = useTeacherNav();
  const photo = user.profileImage ? resolveUploadUrl(user.profileImage) : "";

  return (
    <div className="flex h-full min-h-0 max-h-dvh flex-col overflow-hidden bg-[#F4F6F8]">
      <header className="relative z-10 shrink-0 overflow-hidden bg-gradient-to-b from-[#071958] via-[#0739ac] to-[#0873ed] px-4 pb-3 pt-[calc(var(--safe-top)+0.25rem)] text-white">
        <div className="pointer-events-none absolute -left-10 top-3 h-24 w-24 rounded-full border border-white/15" />
        <div className="pointer-events-none absolute -right-8 -top-6 h-28 w-28 rounded-full border border-white/15" />
        <div className="pointer-events-none absolute right-10 top-14 h-14 w-14 rounded-full border border-white/10" />

        <SheetClose asChild>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onClose();
            }}
            aria-label="Close menu"
            className="absolute right-2.5 top-[calc(var(--safe-top)+0.2rem)] z-30 grid h-8 w-8 place-items-center rounded-full bg-white/20 text-white shadow-sm"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </SheetClose>

        <div className="relative z-10 flex flex-col items-center">
          <span className="grid h-12 w-12 place-items-center overflow-hidden rounded-full border-2 border-white/40 bg-white/15 shadow-md">
            {photo ? (
              <img src={photo} alt="" className="h-full w-full object-cover" />
            ) : (
              <UserRound className="h-6 w-6 text-white/95" strokeWidth={1.5} />
            )}
          </span>
          <h2 className="mt-1.5 max-w-[90%] truncate text-center text-[18px] font-extrabold leading-tight tracking-tight">
            {user.name || "Teacher"}
          </h2>
          <span className="mt-1 rounded-full bg-[#0867cc] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
            Teacher
          </span>
        </div>
      </header>

      <div
        className="min-h-0 flex-1 touch-pan-y space-y-5 overflow-y-auto overscroll-y-contain px-4 py-5 pb-[max(1.25rem,var(--safe-bottom))]"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {SECTIONS.map((section) => {
          const rows = section.entries.filter((e) => nav.has(e.id));
          if (!rows.length) return null;
          return (
            <section key={section.title}>
              <SectionLabel>{section.title}</SectionLabel>
              <MenuCard>
                {rows.map((entry, i) => {
                  const link = nav.get(entry.id)!;
                  return (
                    <div key={entry.id}>
                      {i > 0 ? <RowDivider /> : null}
                      <NavRow
                        icon={<entry.Icon className="h-[18px] w-[18px]" strokeWidth={2} />}
                        label={entry.label || link.label}
                        to={link.href}
                        onClick={onClose}
                      />
                    </div>
                  );
                })}
              </MenuCard>
            </section>
          );
        })}

        <section>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex w-full items-center gap-3.5 rounded-[22px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-4 text-left shadow-[0_10px_28px_rgba(15,23,42,0.08)] transition-colors active:bg-[#FCDADA]"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#FECACA] text-[#DC2626]">
              <LogOut className="h-[18px] w-[18px]" strokeWidth={2.25} />
            </span>
            <span className="text-[16px] font-bold text-[#DC2626]">Logout</span>
          </button>
        </section>
      </div>
    </div>
  );
}
