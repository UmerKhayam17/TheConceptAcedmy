import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, Download, Loader2, Minus, Plus } from "lucide-react";
import { prefersPdfPreview, previewOrDownloadPdf, saveBlobToDevice } from "@/lib/downloadFile";

/**
 * View a PDF instead of downloading it.
 * - Desktop: opens in a new browser tab (as before).
 * - Phone / Android app: full-screen in-app viewer (pdf.js), because Android can't show a PDF
 *   inside a page. A Save / Share button is still available in the viewer.
 */
export async function viewPdf(load: () => Promise<Blob>, fileName: string): Promise<void> {
  if (prefersPdfPreview()) {
    await previewOrDownloadPdf(load, fileName);
    return;
  }
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const close = () => {
    root.unmount();
    host.remove();
  };
  root.render(<PdfViewerOverlay load={load} fileName={fileName} onClose={close} />);
}

let workerReady = false;

/**
 * The worker code is bundled as text (inside a normal .js chunk) and started from a blob URL.
 * Loading the separate .mjs worker file fails on the live server, which serves .mjs as
 * application/octet-stream — browsers and the Android app refuse to run it.
 */
async function loadPdfJs() {
  const pdfjs = await import("pdfjs-dist");
  if (!workerReady) {
    const { default: code } = await import("pdfjs-dist/build/pdf.worker.min.mjs?raw");
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(url, { type: "module" });
    workerReady = true;
  }
  return pdfjs;
}

function PdfViewerOverlay({ load, fileName, onClose }: { load: () => Promise<Blob>; fileName: string; onClose: () => void }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const title = fileName.replace(/\.pdf$/i, "");

  // Phone back button closes the viewer instead of leaving the page.
  useEffect(() => {
    window.history.pushState({ pdfViewer: true }, "");
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", onPop);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const closeViewer = () => {
    if (window.history.state?.pdfViewer) window.history.back();
    else onClose();
  };

  // Load the PDF once.
  useEffect(() => {
    let cancelled = false;
    load()
      .then((b) => {
        if (!cancelled) setBlob(b);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Could not open the report.");
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Render all pages to canvases (re-render on zoom).
  useEffect(() => {
    if (!blob || !pagesRef.current) return;
    let cancelled = false;
    const box = pagesRef.current;
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        if (cancelled) return;
        setPageCount(doc.numPages);
        box.innerHTML = "";
        const width = Math.max(240, box.clientWidth - 24) * zoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const scale = width / base.width;
          const vp = page.getViewport({ scale: scale * dpr });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(vp.width);
          canvas.height = Math.floor(vp.height);
          canvas.style.width = `${Math.floor(base.width * scale)}px`;
          canvas.style.height = `${Math.floor(base.height * scale)}px`;
          canvas.className = "mx-auto mb-3 block rounded-md bg-white shadow-md";
          canvas.setAttribute("aria-label", `Page ${n}`);
          box.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
          // Hide the spinner as soon as the first page is on screen; later pages keep loading below.
          if (n === 1 && !cancelled) setStatus("ready");
        }
        if (!cancelled) setStatus("ready");
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Could not show the report.");
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob, zoom]);

  const save = async () => {
    if (!blob) return;
    setSaving(true);
    try {
      const where = await saveBlobToDevice(blob, fileName);
      setNotice({ ok: true, text: `Saved to ${where}` });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? `Could not save: ${e.message}` : "Could not save the file." });
    } finally {
      setSaving(false);
      window.setTimeout(() => setNotice(null), 3500);
    }
  };

  return (
    <div
      data-fullscreen
      role="dialog"
      aria-modal="true"
      aria-label={`Report: ${title}`}
      className="fixed inset-0 z-[120] flex flex-col bg-[#EEF2F7]"
      // Opened from inside a modal sheet (which blocks clicks outside itself) — stay tappable.
      style={{ pointerEvents: "auto" }}
    >
      <div className="flex shrink-0 items-center gap-2 bg-white px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] shadow-sm">
        <button type="button" onClick={closeViewer} aria-label="Close report" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#17324A] active:bg-slate-100">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-bold text-[#0F172A]">{title}</p>
          <p className="text-[11.5px] text-[#64748B]">{status === "ready" ? `${pageCount} page${pageCount === 1 ? "" : "s"}` : status === "loading" ? "Opening…" : "Not available"}</p>
        </div>
        <button
          type="button"
          onClick={() => void save()}
          disabled={!blob || saving}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#0867cc] px-3.5 text-[13px] font-bold text-white disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Save
        </button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto px-3 pt-3">
        {status === "loading" ? (
          <div className="absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center gap-2 text-[#64748B]">
              <Loader2 className="h-8 w-8 animate-spin text-[#0867cc]" />
              <p className="text-[13px] font-medium">Opening report…</p>
            </div>
          </div>
        ) : null}
        {status === "error" ? (
          <div className="mx-auto mt-10 max-w-xs rounded-2xl bg-white p-5 text-center shadow-sm">
            <p className="text-[15px] font-bold text-[#0F172A]">Report not available</p>
            <p className="mt-1 text-[13px] text-[#64748B]">{error}</p>
            <button type="button" onClick={closeViewer} className="mt-4 h-10 w-full rounded-xl bg-[#0867cc] text-[13.5px] font-bold text-white">
              Close
            </button>
          </div>
        ) : null}
        <div ref={pagesRef} className="pb-24" />
      </div>

      {notice ? (
        <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+4.25rem)] flex justify-center px-4">
          <p
            role="status"
            className={`rounded-full px-4 py-2 text-[13px] font-semibold text-white shadow-lg ${notice.ok ? "bg-[#16A34A]" : "bg-[#DC2626]"}`}
          >
            {notice.text}
          </p>
        </div>
      ) : null}

      {status === "ready" ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#0F172A]/85 p-1 text-white shadow-lg">
            <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))} disabled={zoom <= 1} className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-40">
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-12 text-center text-[12.5px] font-semibold tabular-nums">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, +(z + 0.5).toFixed(1)))} disabled={zoom >= 3} className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-40">
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
