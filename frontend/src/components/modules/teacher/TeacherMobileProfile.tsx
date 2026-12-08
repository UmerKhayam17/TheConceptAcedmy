import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { usePanelSession } from "@/components/panel-header/PanelSessionContext";
import { resolveUploadUrl } from "@/lib/api";
import { fetchMyTeacherSchedule, fetchTeacherAssignments } from "@/lib/timetableApi";
import { InfoRow, ProfileCard } from "@/components/modules/parent/ParentMobileProfile";

const refName = (r: unknown) => (r && typeof r === "object" ? String((r as { name?: string }).name || "") : "");

/** Teacher phone profile — same layout as the parent app's profile. */
export default function TeacherMobileProfile() {
  const { user } = useAuth();
  const { apiSessionId, selected, isLoading: sessionLoading } = usePanelSession();

  const assignmentsQ = useQuery({
    queryKey: ["my-teacher-assignments", apiSessionId],
    queryFn: () => fetchTeacherAssignments({ sessionId: apiSessionId! }),
    enabled: Boolean(apiSessionId),
    staleTime: 60_000,
  });
  const scheduleQ = useQuery({
    queryKey: ["teacher-dashboard-schedule", apiSessionId],
    queryFn: () => fetchMyTeacherSchedule(apiSessionId!),
    enabled: Boolean(apiSessionId),
    staleTime: 60_000,
  });

  const { classes, subjects } = useMemo(() => {
    const c = new Set<string>();
    const s = new Set<string>();
    for (const a of assignmentsQ.data || []) {
      const cls = [refName(a.class), refName(a.section) && `Section ${refName(a.section)}`].filter(Boolean).join(" · ");
      if (cls) c.add(cls);
      if (refName(a.subject)) s.add(refName(a.subject));
    }
    return { classes: [...c].sort(), subjects: [...s].sort() };
  }, [assignmentsQ.data]);
  const lessonsPerWeek = scheduleQ.data?.slots?.length ?? 0;

  const photo = user?.profileImage ? resolveUploadUrl(user.profileImage) : "";
  const loading = assignmentsQ.isLoading;

  return (
    <div className="min-h-full bg-white pb-10">
      <div className="space-y-4 px-4 pt-4">
        <section className="flex flex-col items-center rounded-[22px] bg-white px-4 py-6 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
          <span className="grid h-[72px] w-[72px] place-items-center overflow-hidden rounded-full bg-[#0867cc] text-white shadow-sm">
            {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <UserRound className="h-9 w-9" strokeWidth={1.5} />}
          </span>
          <h2 className="mt-3 max-w-full truncate text-center text-[20px] font-bold text-[#111827]">{user?.name || "Teacher"}</h2>
          <span className="mt-2 rounded-full bg-[#DBEAFE] px-3.5 py-1 text-[12px] font-semibold text-[#0867cc]">Teacher</span>
        </section>

        <ProfileCard title="Account">
          <InfoRow label="Login ID" value={user?.email || "—"} />
          <InfoRow label="Designation" value="Teacher" />
          <InfoRow label="Branch" value="The Concept Academy" />
          <InfoRow label="Session" value={selected?.name || (sessionLoading ? "Loading…" : "—")} last />
        </ProfileCard>

        <ProfileCard title="Teaching">
          {loading ? (
            <div className="space-y-3 px-4 py-4">
              <div className="h-10 animate-pulse rounded-lg bg-[#F1F5F9]" />
              <div className="h-10 animate-pulse rounded-lg bg-[#F1F5F9]" />
            </div>
          ) : classes.length ? (
            <>
              <InfoRow
                label={classes.length === 1 ? "Class" : `Classes (${classes.length})`}
                value={classes.join(", ")}
                valueClassName="whitespace-normal text-[16px] font-bold text-[#0F3A4A]"
              />
              <InfoRow
                label={subjects.length === 1 ? "Subject" : `Subjects (${subjects.length})`}
                value={subjects.join(", ")}
                valueClassName="whitespace-normal"
              />
              <InfoRow label="Lessons per week" value={scheduleQ.isLoading ? "…" : String(lessonsPerWeek)} last />
            </>
          ) : (
            <p className="px-4 py-5 text-[14px] font-medium text-[#94A3B8]">No classes assigned to you yet.</p>
          )}
        </ProfileCard>
      </div>
    </div>
  );
}
