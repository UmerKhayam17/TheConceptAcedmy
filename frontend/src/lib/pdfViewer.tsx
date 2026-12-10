import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Loader2, Minus, Plus } from "lucide-react";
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
let codePromise: Promise<[typeof import("pdfjs-dist"), { default: string }]> | null = null;

/** Download the viewer code once (cached by the phone afterwards). */
function loadViewerCode() {
  if (!codePromise) {
    codePromise = Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?raw")]);
    codePromise.catch(() => {
      codePromise = null; // allow a retry after a network error
    });
  }
  return codePromise;
}

/**
 * Teacher app: fetch the viewer code quietly in the background (after the screen is ready),
 * so the first report opens without waiting for it.
 */
export function preloadPdfViewer() {
  if (typeof window === "undefined" || prefersPdfPreview()) return;
  const start = () => void loadViewerCode().catch(() => undefined);
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(start, { timeout: 8000 });
  else window.setTimeout(start, 4000);
}

/**
 * The worker code is bundled as text (inside a normal .js chunk) and started from a blob URL.
 * Loading the separate .mjs worker file fails on the live server, which serves .mjs as
 * application/octet-stream — browsers and the Android app refuse to run it.
 */
async function loadPdfJs() {
  const [pdfjs, { default: code }] = await loadViewerCode();
  if (!workerReady) {
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(url, { type: "module" });
    workerReady = true;
  }
  return pdfjs;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
type PdfDoc = Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfJs>>["getDocument"]>["promise"]>;

function PdfViewerOverlay({ load, fileName, onClose }: { load: () => Promise<Blob>; fileName: string; onClose: () => void }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const zoomRef = useRef(1);
  /** After a pinch / double-tap: keep the point under the fingers in place once re-drawn. */
  const focusRef = useRef<{ cx: number; cy: number; mx: number; my: number; k: number } | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [page, setPage] = useState(1);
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

  // Load the PDF once — and the viewer code at the same time (not one after the other).
  useEffect(() => {
    void loadViewerCode().catch(() => undefined);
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

  // Read the PDF once.
  useEffect(() => {
    if (!blob) return;
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const d = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        if (!cancelled) {
          setPageCount(d.numPages);
          setDoc(d);
        }
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Could not show the report.");
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const restoreFocus = () => {
    const f = focusRef.current;
    const sc = scrollRef.current;
    if (!f || !sc) return;
    sc.scrollLeft = Math.max(0, f.cx * f.k - f.mx);
    sc.scrollTop = Math.max(0, f.cy * f.k - f.my);
  };

  // Draw all pages (again when the zoom changes). Canvas size is capped so phones don't run out of memory.
  useEffect(() => {
    if (!doc || !pagesRef.current) return;
    let cancelled = false;
    const box = pagesRef.current;
    (async () => {
      try {
        box.innerHTML = "";
        const viewW = scrollRef.current?.clientWidth || box.clientWidth;
        const width = Math.max(240, viewW - 24) * zoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5, 4096 / width);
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
          if (n === 1 && !cancelled) {
            setStatus("ready");
            restoreFocus();
          }
        }
        if (!cancelled) {
          setStatus("ready");
          restoreFocus();
          focusRef.current = null;
        }
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Could not show the report.");
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, zoom]);

  /** Glide to page n (1-based). */
  const goToPage = (n: number) => {
    const sc = scrollRef.current;
    const canvases = pagesRef.current?.querySelectorAll("canvas");
    if (!sc || !canvases?.length) return;
    const i = Math.min(canvases.length, Math.max(1, n)) - 1;
    const target = canvases[i] as HTMLCanvasElement;
    sc.scrollTo({ top: target.offsetTop - 12, left: 0, behavior: "smooth" });
    setPage(i + 1);
  };
  const pageRef = useRef(1);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  // Keep the page number in step with scrolling.
  useEffect(() => {
    const sc = scrollRef.current;
    if (!sc) return;
    const onScroll = () => {
      const canvases = pagesRef.current?.querySelectorAll("canvas");
      if (!canvases?.length) return;
      const mid = sc.scrollTop + sc.clientHeight / 3;
      let n = 1;
      canvases.forEach((c, i) => {
        if ((c as HTMLCanvasElement).offsetTop <= mid) n = i + 1;
      });
      setPage(n);
    };
    sc.addEventListener("scroll", onScroll, { passive: true });
    return () => sc.removeEventListener("scroll", onScroll);
  }, []);

  /** Zoom to `next`, keeping the point (px, py — relative to the scroll box) where it is. */
  const zoomAt = (next: number, px?: number, py?: number) => {
    const sc = scrollRef.current;
    const z0 = zoomRef.current;
    const target = clampZoom(next);
    if (!sc || target === z0) return;
    const mx = px ?? sc.clientWidth / 2;
    const my = py ?? sc.clientHeight / 2;
    focusRef.current = { cx: sc.scrollLeft + mx, cy: sc.scrollTop + my, mx, my, k: target / z0 };
    setZoom(target);
  };

  // Finger zoom: pinch with two fingers, double-tap to zoom in / back out.
  useEffect(() => {
    const sc = scrollRef.current;
    const pages = pagesRef.current;
    if (!sc || !pages) return;
    let pinch: { d0: number; z0: number; cx: number; cy: number; mx: number; my: number; live: number } | null = null;
    let lastTap = 0;
    let moved = false;
    let swipe: { x: number; y: number; t: number } | null = null;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => {
      moved = false;
      swipe = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
      if (e.touches.length === 2) {
        e.preventDefault();
        const r = sc.getBoundingClientRect();
        const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left;
        const my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
        pinch = { d0: dist(e.touches), z0: zoomRef.current, cx: sc.scrollLeft + mx, cy: sc.scrollTop + my, mx, my, live: 1 };
        pages.style.transformOrigin = `${pinch.cx}px ${pinch.cy - 12}px`;
      }
    };
    const onMove = (e: TouchEvent) => {
      moved = true;
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const target = clampZoom((pinch.z0 * dist(e.touches)) / pinch.d0);
      pinch.live = target / pinch.z0;
      pages.style.transform = `scale(${pinch.live})`;
    };
    const onEnd = (e: TouchEvent) => {
      if (pinch && e.touches.length < 2) {
        const p = pinch;
        pinch = null;
        pages.style.transform = "";
        const target = clampZoom(p.z0 * p.live);
        if (target !== p.z0) {
          focusRef.current = { cx: p.cx, cy: p.cy, mx: p.mx, my: p.my, k: target / p.z0 };
          setZoom(target);
        }
        return;
      }
      // Swipe left / right (at normal size) → next / previous page.
      if (swipe && e.touches.length === 0 && e.changedTouches.length === 1 && zoomRef.current <= 1) {
        const t = e.changedTouches[0];
        const dx = t.clientX - swipe.x;
        const dy = t.clientY - swipe.y;
        const quick = Date.now() - swipe.t < 700;
        swipe = null;
        if (quick && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          goToPage(pageRef.current + (dx < 0 ? 1 : -1));
          return;
        }
      }
      if (e.touches.length === 0 && e.changedTouches.length === 1 && !moved) {
        const now = Date.now();
        if (now - lastTap < 300) {
          const r = sc.getBoundingClientRect();
          const t = e.changedTouches[0];
          zoomAt(zoomRef.current > 1 ? 1 : 2, t.clientX - r.left, t.clientY - r.top);
          lastTap = 0;
        } else lastTap = now;
      }
    };
    sc.addEventListener("touchstart", onStart, { passive: false });
    sc.addEventListener("touchmove", onMove, { passive: false });
    sc.addEventListener("touchend", onEnd);
    return () => {
      sc.removeEventListener("touchstart", onStart);
      sc.removeEventListener("touchmove", onMove);
      sc.removeEventListener("touchend", onEnd);
    };
  }, []);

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

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto overscroll-contain px-3 pt-3" style={{ touchAction: "pan-x pan-y" }}>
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
        <div ref={pagesRef} className="w-max min-w-full pb-24" />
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
            {pageCount > 1 ? (
              <>
                <button type="button" aria-label="Previous page" onClick={() => goToPage(page - 1)} disabled={page <= 1} className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-40">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[52px] text-center text-[12.5px] font-semibold tabular-nums" aria-label="Page">
                  {page} / {pageCount}
                </span>
                <button type="button" aria-label="Next page" onClick={() => goToPage(page + 1)} disabled={page >= pageCount} className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-40">
                  <ChevronRight className="h-4 w-4" />
                </button>
                <span className="mx-0.5 h-5 w-px bg-white/25" aria-hidden />
              </>
            ) : null}
            <button type="button" aria-label="Zoom out" onClick={() => zoomAt(zoom - 0.5)} disabled={zoom <= MIN_ZOOM} className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-40">
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-12 text-center text-[12.5px] font-semibold tabular-nums">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" onClick={() => zoomAt(zoom + 0.5)} disabled={zoom >= MAX_ZOOM} className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-40">
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
