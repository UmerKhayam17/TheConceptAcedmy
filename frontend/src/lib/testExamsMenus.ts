import type { ComponentType } from "react";
import { CalendarDays, ClipboardList, FileBadge, GraduationCap } from "lucide-react";
import type { Role } from "./auth";

export type TestExamsSection = "enter-tests" | "term-exams" | "date-sheet" | "report-card";

export const TEST_EXAMS_SECTIONS: {
  key: TestExamsSection;
  label: string;
  icon: ComponentType<{ className?: string }>;
}[] = [
  { key: "enter-tests", label: "Test Scheduling", icon: ClipboardList },
  { key: "term-exams", label: "Exams", icon: GraduationCap },
  { key: "date-sheet", label: "Date sheet", icon: CalendarDays },
  { key: "report-card", label: "Report Card", icon: FileBadge },
];

export const DEFAULT_TEST_EXAMS_SECTION: TestExamsSection = "enter-tests";

export function isTestExamsSection(value: string | undefined): value is TestExamsSection {
  return TEST_EXAMS_SECTIONS.some((s) => s.key === value);
}

const MONGO_ID = /^[a-f0-9]{24}$/i;

export function isClassTestId(value: string | undefined): value is string {
  return Boolean(value && MONGO_ID.test(value));
}

export function isClassTestSeriesId(value: string | undefined): value is string {
  return isClassTestId(value);
}

/** Series schedule detail — all dates in one recurring test. */
export function classTestSeriesHref(role: Role, seriesId: string) {
  return `/panel/${role}/exams/enter-tests/series/${seriesId}`;
}

export function testExamsHref(role: Role, section: TestExamsSection = DEFAULT_TEST_EXAMS_SECTION) {
  return `/panel/${role}/exams/${section}`;
}

/** Marks entry page for one class test — all students in the class. */
export function classTestMarksHref(role: Role, testId: string) {
  return `/panel/${role}/exams/enter-tests/${testId}`;
}

export function isExamId(value: string | undefined): value is string {
  return isClassTestId(value);
}

/** Marks entry page for one term exam (optional subject deep-link). */
export function examMarksHref(role: Role, examId: string, subjectId?: string) {
  const base = `/panel/${role}/exams/term-exams/${examId}`;
  if (!subjectId) return base;
  return `${base}?subject=${encodeURIComponent(subjectId)}`;
}

/** Report card student list for one class-test batch. */
export function reportCardTestHref(role: Role, testId: string) {
  return `/panel/${role}/exams/report-card/test/${testId}`;
}

/** Report card student list for one published term exam. */
export function reportCardExamHref(role: Role, examId: string, sectionId?: string) {
  const base = `/panel/${role}/exams/report-card/exam/${examId}`;
  return sectionId ? `${base}?section=${encodeURIComponent(sectionId)}` : base;
}

/** Date sheet subject schedule for one assessment batch (paper id). */
export function dateSheetBatchHref(role: Role, paperId: string) {
  return `/panel/${role}/exams/date-sheet/batch/${paperId}`;
}

export function findTestExamsSection(section: string | undefined): TestExamsSection {
  return isTestExamsSection(section) ? section : DEFAULT_TEST_EXAMS_SECTION;
}
