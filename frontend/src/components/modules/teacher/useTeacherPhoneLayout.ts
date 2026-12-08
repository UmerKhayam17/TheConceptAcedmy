import { useEffect } from "react";
import "./teacherPhone.css";

/** Tables with more visible columns than this keep a side-scroll instead of turning into cards. */
const MAX_CARD_COLUMNS = 12;
const PHONE = "(max-width: 767px)";

function visible(el: Element) {
  return getComputedStyle(el).display !== "none";
}

/** Give each body cell the text of its column heading, and pick cards vs side-scroll per table. */
function prepareTable(table: HTMLTableElement) {
  const headRow = table.tHead?.rows[table.tHead.rows.length - 1];
  if (!headRow) {
    table.classList.add("tp-scroll");
    table.parentElement?.classList.add("tp-scroll-wrap");
    return;
  }
  const labels: string[] = [];
  let visibleCols = 0;
  for (const th of Array.from(headRow.cells)) {
    const text = (th.innerText || th.textContent || "").replace(/\s+/g, " ").trim();
    for (let i = 0; i < (th.colSpan || 1); i += 1) labels.push(text);
    if (visible(th)) visibleCols += th.colSpan || 1;
  }
  const asCards = visibleCols > 0 && visibleCols <= MAX_CARD_COLUMNS;
  table.classList.toggle("tp-cards", asCards);
  table.classList.toggle("tp-scroll", !asCards);
  table.parentElement?.classList.toggle("tp-scroll-wrap", !asCards);
  if (!asCards) return;
  const isSerial = (label: string) => /^(#|s\.?\s?no\.?|sr\.?\s?(no\.?)?|no\.?)$/i.test(label);
  // A "Student" / "Name" column makes the best card title when the table has one.
  const nameCol = labels.findIndex((l) => /^(student|student name|name|parent|teacher)$/i.test(l));
  for (const body of Array.from(table.tBodies)) {
    for (const row of Array.from(body.rows)) {
      let col = 0;
      let titled = false;
      for (const cell of Array.from(row.cells)) {
        const span = cell.colSpan || 1;
        const label = span > 1 ? "" : labels[col] || "";
        if (cell.getAttribute("data-label") !== label) cell.setAttribute("data-label", label);
        // Card layout roles: a lone checkbox floats top-right, a "#" column is hidden,
        // and the first remaining column becomes the card title.
        const checkboxOnly =
          !titled &&
          Boolean(cell.querySelector('[role="checkbox"], input[type="checkbox"]')) &&
          !(cell.innerText || "").trim();
        const serial = !checkboxOnly && isSerial(label);
        const title =
          nameCol >= 0
            ? col === nameCol && span === 1
            : !titled && !checkboxOnly && !serial && span === 1 && cell.offsetParent !== null;
        cell.classList.toggle("tp-check", checkboxOnly);
        cell.classList.toggle("tp-hide", serial);
        cell.classList.toggle("tp-title", title);
        if (title) titled = true;
        col += span;
      }
    }
  }
}

/**
 * Teacher phone layout: turns desktop tables (pages and pop-up dialogs) into stacked cards
 * (one card per row, "Column: value" lines) as they render and update. Styles live in
 * teacherPhone.css and only apply under `body[data-teacher-phone]` on phone-width screens.
 */
export function useTeacherPhoneLayout(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const el = document.body;
    el.dataset.teacherPhone = "";
    const mql = window.matchMedia(PHONE);
    let frame = 0;
    const run = () => {
      frame = 0;
      if (!mql.matches) return;
      el.querySelectorAll("table").forEach((t) => prepareTable(t as HTMLTableElement));
      // Teachers only ever see their own classes, so "all classes" means all of theirs.
      el.querySelectorAll("option").forEach((o) => {
        if (/^all classes \(school \+ college\)$/i.test(o.text.trim())) o.text = "All my classes";
      });
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(run);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(el, { childList: true, subtree: true, characterData: true });
    mql.addEventListener("change", schedule);
    schedule();
    return () => {
      observer.disconnect();
      delete el.dataset.teacherPhone;
      mql.removeEventListener("change", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [enabled]);
}
