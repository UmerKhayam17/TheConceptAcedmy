import { Facebook, GraduationCap, LogOut, Moon, Share2, ShieldCheck, User, UserRound, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { SheetClose } from "@/components/ui/sheet";
import type { SessionUser } from "@/lib/auth";
import { logout } from "@/lib/auth";
import { resolveUploadUrl } from "@/lib/api";
import {
  IconBubble,
  MenuCard,
  NavRow,
  RowDivider,
  SectionLabel,
} from "@/components/modules/parent/ParentMobileSidebar";
import { useTeacherNav } from "./useTeacherNav";

/** Teacher phone menu — same sections as the parent app menu; screens already on the home screen are not repeated. */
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
        <section>
          <SectionLabel>Account</SectionLabel>
          <MenuCard>
            {[
              { id: "profile", label: "My Profile", icon: <User className="h-[18px] w-[18px]" strokeWidth={2} /> },
              { id: "my-subjects", label: "My Subjects", icon: <GraduationCap className="h-[18px] w-[18px]" strokeWidth={2} /> },
            ]
              .filter((row) => nav.has(row.id))
              .map((row, i) => (
                <div key={row.id}>
                  {i > 0 ? <RowDivider /> : null}
                  <NavRow icon={row.icon} label={row.label} to={nav.get(row.id)!.href} onClick={onClose} />
                </div>
              ))}
          </MenuCard>
        </section>

        <section>
          <SectionLabel>Preferences</SectionLabel>
          <MenuCard>
            <div className="flex items-center gap-3.5 px-4 py-4 opacity-45">
              <IconBubble>
                <Moon className="h-[18px] w-[18px]" strokeWidth={2} />
              </IconBubble>
              <span className="min-w-0 flex-1 text-[16px] font-bold text-[#0F172A]">Dark Mode</span>
              <Switch
                checked={false}
                disabled
                aria-label="Toggle dark mode"
                className={cn(
                  "h-[26px] w-[46px] cursor-not-allowed data-[state=checked]:bg-[#0867cc] data-[state=unchecked]:bg-[#CBD5E1]",
                  "[&>span]:h-[22px] [&>span]:w-[22px] data-[state=checked]:[&>span]:translate-x-[20px]",
                )}
              />
            </div>
          </MenuCard>
        </section>

        <section>
          <SectionLabel>Support & More</SectionLabel>
          <MenuCard>
            <NavRow icon={<Share2 className="h-[18px] w-[18px]" strokeWidth={2} />} label="Share App" disabled />
            <RowDivider />
            <NavRow icon={<ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />} label="Privacy Policy" disabled />
            <RowDivider />
            <NavRow icon={<Facebook className="h-[18px] w-[18px]" strokeWidth={2} />} label="Facebook Rate Us" disabled />
          </MenuCard>
        </section>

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
