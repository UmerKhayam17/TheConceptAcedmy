import { Capacitor } from "@capacitor/core";

/** Convert a Blob to base64 (no data: prefix) for Capacitor Filesystem. */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "");
      const comma = raw.indexOf(",");
      resolve(comma >= 0 ? raw.slice(comma + 1) : raw);
    };
    reader.onerror = () => reject(reader.error || new Error("Failed to read file"));
    reader.readAsDataURL(blob);
  });
}

function safeFileName(name: string, fallback = "download.pdf"): string {
  const cleaned = String(name || fallback).replace(/[^\w.\-]+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}

/**
 * Save a blob as a file download.
 * - Web: standard browser download
 * - Capacitor (Android/iOS): write to Documents, then open the native share sheet
 *   so the PDF can be saved/opened without leaving the app for Chrome.
 */
export async function downloadBlobFile(blob: Blob, fileName: string): Promise<void> {
  const name = safeFileName(fileName);

  if (Capacitor.isNativePlatform()) {
    try {
      const { Directory, Filesystem } = await import("@capacitor/filesystem");
      const { Share } = await import("@capacitor/share");
      const data = await blobToBase64(blob);
      await Filesystem.writeFile({
        path: name,
        data,
        directory: Directory.Documents,
      });
      const { uri } = await Filesystem.getUri({
        path: name,
        directory: Directory.Documents,
      });
      await Share.share({
        title: name,
        url: uri,
        dialogTitle: "Save result PDF",
      });
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || "");
      // Share sheet cancel is fine — file may already be saved.
      if (/cancel|dismiss|abort/i.test(message)) return;
      // Plugin missing / native bridge not ready → fall through to web download.
      if (!/not implemented|plugin|unavailable|reject/i.test(message)) throw error;
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}


/**
 * Save straight to the phone — no share screen.
 * - Android/iOS app: writes to Documents/TCA Reports (a numbered copy if the name exists).
 * - Browser: normal direct download.
 * @returns where the file went, for a short "Saved to …" message
 */
export async function saveBlobToDevice(blob: Blob, fileName: string): Promise<string> {
  const name = safeFileName(fileName);
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return "Downloads";
  }
  const { Directory, Filesystem } = await import("@capacitor/filesystem");
  const folder = "TCA Reports";
  const data = await blobToBase64(blob);
  const exists = async (path: string) => {
    try {
      await Filesystem.stat({ path, directory: Directory.Documents });
      return true;
    } catch {
      return false;
    }
  };
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let path = `${folder}/${name}`;
  for (let n = 1; (await exists(path)) && n < 100; n++) path = `${folder}/${base} (${n})${ext}`;
  const write = () => Filesystem.writeFile({ path, data, directory: Directory.Documents, recursive: true });
  try {
    await write();
  } catch {
    // Older Android needs storage permission for the public Documents folder.
    await Filesystem.requestPermissions().catch(() => undefined);
    await write();
  }
  return `Documents › ${folder}`;
}

/** Desktop web (not the phone app, not a phone-sized screen): PDFs open in a preview tab. */
export function prefersPdfPreview(): boolean {
  if (Capacitor.isNativePlatform()) return false;
  return typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches;
}

/**
 * Desktop: open the PDF in a new tab to view / print (like the other report buttons).
 * Phone / app: download it. The tab is opened before loading so pop-up blockers allow it.
 * @returns "preview" or "download" — what actually happened
 */
export async function previewOrDownloadPdf(load: () => Promise<Blob>, fileName: string): Promise<"preview" | "download"> {
  if (!prefersPdfPreview()) {
    await downloadBlobFile(await load(), fileName);
    return "download";
  }
  const tab = window.open("about:blank", "_blank");
  try {
    const blob = await load();
    const url = URL.createObjectURL(blob);
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
    if (tab && !tab.closed) {
      tab.location.replace(url);
      tab.focus();
      return "preview";
    }
    await downloadBlobFile(blob, fileName);
    return "download";
  } catch (err) {
    tab?.close();
    throw err;
  }
}
