import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, RefreshCw, RotateCcw, Send, X } from "lucide-react";

/**
 * Full-screen in-app camera: live preview → shutter → Retake / Send.
 * Works in the Android app, phone browsers and on computers with a webcam.
 * When the camera can't be opened (no camera, permission refused, insecure page),
 * `onUnavailable` is called so the caller can fall back to the system picker.
 */
export default function CameraCapture({
  open,
  onClose,
  onCapture,
  onUnavailable,
  title = "Take a photo",
  question = "Send this photo?",
  confirmLabel = "Send",
}: {
  title?: string;
  question?: string;
  confirmLabel?: string;
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  onUnavailable: (reason: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [ready, setReady] = useState(false);
  const [shot, setShot] = useState<{ url: string; blob: Blob } | null>(null);
  const [canSwitch, setCanSwitch] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setReady(false);
  }, []);

  useEffect(() => {
    if (!open || shot) return;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        onUnavailable("This device can't open the camera here.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setReady(true);
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        setCanSwitch(devices.filter((d) => d.kind === "videoinput").length > 1);
      } catch (err) {
        const name = (err as { name?: string })?.name || "";
        onUnavailable(
          name === "NotAllowedError"
            ? "Camera permission was refused."
            : name === "NotFoundError"
              ? "No camera found on this device."
              : "The camera could not be opened.",
        );
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [open, facing, shot, onUnavailable, stop]);

  useEffect(() => () => {
    if (shot) URL.revokeObjectURL(shot.url);
  }, [shot]);

  const close = () => {
    stop();
    setShot(null);
    onClose();
  };

  const takePhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (facing === "user") {
      // Selfie preview is mirrored; save the photo the same way the user saw it.
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob) return;
    stop();
    setShot({ url: URL.createObjectURL(blob), blob });
  };

  const send = () => {
    if (!shot) return;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
    onCapture(new File([shot.blob], `photo-${stamp}.jpg`, { type: "image/jpeg" }));
    setShot(null);
    onClose();
  };

  if (!open) return null;
  return createPortal(
    <div data-fullscreen className="fixed inset-0 z-[100] flex flex-col bg-black text-white" role="dialog" aria-label="Camera">
      <div className="flex items-center justify-between px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={close} aria-label="Close camera" className="grid h-11 w-11 place-items-center rounded-full bg-white/15">
          <X className="h-5 w-5" />
        </button>
        <span className="text-[15px] font-semibold">{shot ? question : title}</span>
        {canSwitch && !shot ? (
          <button
            type="button"
            onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
            aria-label="Switch camera"
            className="grid h-11 w-11 place-items-center rounded-full bg-white/15"
          >
            <RefreshCw className="h-5 w-5" />
          </button>
        ) : (
          <span className="w-11" />
        )}
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {shot ? (
          <img src={shot.url} alt="Captured photo" className="max-h-full max-w-full object-contain" />
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-contain"
              style={{ transform: facing === "user" ? "scaleX(-1)" : undefined }}
            />
            {!ready ? <p className="absolute text-[14px] text-white/70">Opening camera…</p> : null}
          </>
        )}
      </div>

      <div className="flex items-center justify-center gap-10 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
        {shot ? (
          <>
            <button
              type="button"
              onClick={() => setShot(null)}
              className="flex h-12 items-center gap-2 rounded-full bg-white/15 px-5 text-[15px] font-semibold"
            >
              <RotateCcw className="h-5 w-5" /> Retake
            </button>
            <button
              type="button"
              onClick={send}
              className="flex h-12 items-center gap-2 rounded-full bg-[#00a884] px-6 text-[15px] font-bold"
            >
              <Send className="h-5 w-5" /> {confirmLabel}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={takePhoto}
            disabled={!ready}
            aria-label="Take photo"
            className="grid h-[74px] w-[74px] place-items-center rounded-full border-4 border-white bg-white/20 disabled:opacity-40"
          >
            <Camera className="h-7 w-7" />
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
