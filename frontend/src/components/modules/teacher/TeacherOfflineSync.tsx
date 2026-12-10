import { useEffect, useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { fetchMyTeacherSchedule, fetchTeacherAssignments } from "@/lib/timetableApi";
import { fetchAppointmentSummary, fetchAppointments } from "@/lib/appointmentsApi";
import { fetchAnnouncements } from "@/lib/announcementApi";
import { fetchAssessmentAssignments, fetchAssessmentDateSheet, fetchTeacherTestScope } from "@/lib/configApi";
import { fetchClassTests } from "@/lib/studentManagementApi";
import { fetchStaffPeriodDay, fetchStaffPeriodMonth } from "@/lib/aiAttendanceApi";
import { localTodayYmd } from "@/lib/localDate";
import { preloadPdfViewer } from "@/lib/pdfViewer";

/**
 * Teacher phone app: in the background, load every main teacher screen's data into the
 * query cache (which App.tsx saves on the device). Screens then open instantly — even ones
 * the teacher hasn't opened yet — and refresh themselves from the server in the background.
 *
 * IMPORTANT: each key below must match the key the screen uses (components/modules/teacher/*).
 * If a screen's key changes, update it here too; otherwise that screen just loads normally.
 */

/** Don't re-download everything more often than this (screens refresh themselves anyway). */
const MIN_INTERVAL_MS = 10 * 60_000;
const LAST_SYNC_KEY = "teacher-offline-sync-at";

async function syncTeacherData(qc: QueryClient, sid: string) {
  const today = localTodayYmd();
  const [ty, tm] = today.split("-").map(Number);
  const jobs: [readonly unknown[], () => Promise<unknown>][] = [
    [["teacher-dashboard-schedule", sid], () => fetchMyTeacherSchedule(sid)],
    [["my-teacher-assignments", sid], () => fetchTeacherAssignments({ sessionId: sid })],
    [["appointments", "summary"], fetchAppointmentSummary],
    [["appointments", "teacher"], () => fetchAppointments()],
    [["announcements", "all"], () => fetchAnnouncements()],
    [["assessment-date-sheet", sid, "", ""], () => fetchAssessmentDateSheet(sid, {})],
    [["teacher-test-scope", sid], () => fetchTeacherTestScope(sid)],
    [["assessment-assignments", sid, "test"], () => fetchAssessmentAssignments(sid, { category: "test" })],
    [["assessment-assignments", sid, "exam"], () => fetchAssessmentAssignments(sid, { category: "exam" })],
    [["class-tests", "", sid, "marks-list"], () => fetchClassTests(undefined, undefined, sid)],
    [["teacher-my-attendance-day", sid, today], () => fetchStaffPeriodDay(today, sid)],
    [["teacher-my-attendance-month", sid, tm, ty], () => fetchStaffPeriodMonth(tm, ty, sid)],
  ];
  // Two at a time so the background download never crowds out the screen the teacher is using.
  for (let i = 0; i < jobs.length; i += 2) {
    await Promise.all(
      jobs.slice(i, i + 2).map(([queryKey, queryFn]) =>
        qc.prefetchQuery({ queryKey: queryKey as unknown[], queryFn, staleTime: 60_000 }).catch(() => undefined),
      ),
    );
  }
}

export default function TeacherOfflineSync({ userId, sessionId }: { userId: string; sessionId: string | null | undefined }) {
  const qc = useQueryClient();
  const running = useRef(false);

  // Reports open in an in-app viewer: fetch its code in the background once the app is idle.
  useEffect(() => {
    preloadPdfViewer();
  }, []);

  useEffect(() => {
    if (!sessionId || running.current) return;
    const key = `${LAST_SYNC_KEY}:${userId}:${sessionId}`;
    const last = Number(window.localStorage.getItem(key) || 0);
    if (Date.now() - last < MIN_INTERVAL_MS) return;
    // Start after the first screen has loaded.
    const timer = window.setTimeout(() => {
      running.current = true;
      void syncTeacherData(qc, sessionId).finally(() => {
        running.current = false;
        try {
          window.localStorage.setItem(key, String(Date.now()));
        } catch {
          /* storage full or unavailable */
        }
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [qc, userId, sessionId]);

  return null;
}
