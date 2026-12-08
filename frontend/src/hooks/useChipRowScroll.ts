import { useEffect } from "react";

/** Chip / tab rows that hide their scrollbar and slide sideways (Tailwind `[scrollbar-width:none]`). */
function chipRowFrom(target: EventTarget | null): HTMLElement | null {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body) {
    if (
      typeof el.className === "string" &&
      el.className.includes("scrollbar-width:none") &&
      el.scrollWidth > el.clientWidth + 1
    ) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

/**
 * Lets hidden-scrollbar chip rows slide with a mouse too (wheel and click-and-drag), the way a
 * finger swipe already slides them on phones. Only those rows are affected — tables and page
 * scrolling keep their normal behaviour.
 */
export function useChipRowScroll(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let drag: { el: HTMLElement; startX: number; startLeft: number; moved: boolean } | null = null;

    const onWheel = (e: WheelEvent) => {
      const row = chipRowFrom(e.target);
      if (!row || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = row.scrollWidth - row.clientWidth;
      const next = Math.min(max, Math.max(0, row.scrollLeft + e.deltaY));
      if (next === row.scrollLeft) return; // at the end: let the page scroll instead
      row.scrollLeft = next;
      e.preventDefault();
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const row = chipRowFrom(e.target);
      if (row) drag = { el: row, startX: e.clientX, startLeft: row.scrollLeft, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      if (!drag.moved && Math.abs(dx) < 5) return;
      drag.moved = true;
      drag.el.scrollLeft = drag.startLeft - dx;
    };
    const onUp = () => {
      if (drag?.moved) {
        // A drag is not a tap: swallow the click that follows it.
        const stop = (ev: Event) => {
          ev.stopPropagation();
          ev.preventDefault();
        };
        window.addEventListener("click", stop, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 0);
      }
      drag = null;
    };

    document.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    return () => {
      document.removeEventListener("wheel", onWheel);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
    };
  }, [enabled]);
}
