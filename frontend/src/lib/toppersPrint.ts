import { fetchClassTestToppersPdf } from "@/lib/studentManagementApi";
import { fetchExamToppersPdf } from "@/lib/examApi";
import { saveBlobToDevice } from "@/lib/downloadFile";
import { viewPdf } from "@/lib/pdfViewer";

export type ToppersTarget = {
  kind: "test" | "exam";
  /** Class-test id (any subject of the test round) or exam id. */
  id: string;
  /** Used in the file name, e.g. "Test 1 · 9th". */
  title: string;
};

/**
 * Toppers list for a test round / exam: PDF opens in the viewer (new tab on desktop),
 * Excel is saved straight to the computer / phone.
 * @returns where the Excel file went (null for PDF)
 */
export async function printToppers(
  target: ToppersTarget,
  { positions, format, sectionId, sectionName }: {
    positions: string;
    format: "pdf" | "excel";
    sectionId?: string;
    sectionName?: string;
  },
): Promise<string | null> {
  const top = positions === "all" ? "All positions" : `Top ${positions}`;
  const scope = sectionId ? `Section ${sectionName || ""}`.trim() : "All sections";
  const base = `Toppers (${top}, ${scope}) ${target.title}`.replace(/\s*[—–]\s*/g, " ").trim();
  const load = () =>
    target.kind === "test"
      ? fetchClassTestToppersPdf(target.id, format, positions, sectionId)
      : fetchExamToppersPdf(target.id, format, positions, sectionId);
  if (format === "excel") {
    const blob = await load();
    return saveBlobToDevice(blob, `${base}.xlsx`);
  }
  await viewPdf(load, `${base}.pdf`);
  return null;
}
