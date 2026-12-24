import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { usePanelSessionOptional } from "@/components/panel-header/PanelSessionContext";
import { getSession } from "@/lib/auth";
import { localTodayYmd } from "@/lib/localDate";

/**
 * List filters that stay as the user left them (opening a detail page, refresh, next visit)
 * until they press "Clear filters". Kept in localStorage, separately per signed-in user.
 *
 *   const [search, setSearch] = useSavedFilter("students", "search", "");
 *   <ClearFiltersButton scope="students" />
 *
 * Only values that differ from the default are stored, so "saved" means "a filter is on".
 * An empty scope turns saving off (plain component state).
 */
const PREFIX = "tces_filters:";

type Entry = {
  v: unknown;
  /** Academic session this value belongs to (class / section ids differ per session). */
  s?: string;
  /** Only valid on this day (YYYY-MM-DD). */
  d?: string;
  /** Remembered selection, not a filter: "Clear filters" ignores it. */
  q?: 1;
};
type Bucket = Record<string, Entry>;

export type SavedFilterOptions = {
  /** Keep a separate value for each academic session (use for class / section / student ids). */
  perSession?: boolean;
  /** Forget the value the next day (dates that decide which day is being marked). */
  todayOnly?: boolean;
  /** Remembered selection that is always set (e.g. the open class); not cleared by the button. */
  quiet?: boolean;
};

const EMPTY: Bucket = {};
const cache = new Map<string, Bucket>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  // Another tab changed or cleared a filter.
  window.addEventListener("storage", (e) => {
    if (e.key !== null && !e.key.startsWith(PREFIX)) return;
    if (e.key === null) cache.clear();
    else cache.delete(e.key);
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(key: string): Bucket {
  if (!key) return EMPTY;
  let bucket = cache.get(key);
  if (!bucket) {
    bucket = EMPTY;
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "null");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) bucket = parsed as Bucket;
    } catch {
      /* storage blocked or damaged: start with no saved filters */
    }
    cache.set(key, bucket);
  }
  return bucket;
}

function write(key: string, bucket: Bucket) {
  cache.set(key, bucket);
  try {
    if (Object.keys(bucket).length) localStorage.setItem(key, JSON.stringify(bucket));
    else localStorage.removeItem(key);
  } catch {
    /* storage blocked: filters still work until the page is reloaded */
  }
  notify();
}

const bucketKey = (scope: string) => (scope ? `${PREFIX}${getSession()?.id || "guest"}:${scope}` : "");
const isExpired = (entry: Entry) => Boolean(entry.d && entry.d !== localTodayYmd());

export function useSavedFilter<T>(
  scope: string,
  name: string,
  initial: T | (() => T),
  { perSession, todayOnly, quiet }: SavedFilterOptions = {},
): [T, (value: T | ((prev: T) => T)) => void] {
  const [local, setLocal] = useState<T>(initial);
  const sessionId = usePanelSessionOptional()?.sessionId || "";
  const session = perSession ? sessionId : "";
  const key = bucketKey(scope);
  const field = session ? `${name}@${session}` : name;

  const entry = useSyncExternalStore(subscribe, () => read(key)[field]);
  const fallback = typeof initial === "function" ? (initial as () => T)() : initial;
  const value = !key ? local : entry && !isExpired(entry) ? (entry.v as T) : fallback;

  const latest = useRef({ value, fallback });
  latest.current = { value, fallback };

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      if (!key) {
        setLocal(next);
        return;
      }
      const v = typeof next === "function" ? (next as (prev: T) => T)(latest.current.value) : next;
      latest.current.value = v;
      const bucket = { ...read(key) };
      if (v === latest.current.fallback) {
        if (!(field in bucket)) return;
        delete bucket[field];
      } else {
        bucket[field] = {
          v,
          ...(session ? { s: session } : {}),
          ...(todayOnly ? { d: localTodayYmd() } : {}),
          ...(quiet ? { q: 1 as const } : {}),
        };
      }
      write(key, bucket);
    },
    [key, field, session, todayOnly, quiet],
  );

  return [value, setValue];
}

/**
 * Two values that only make sense together (from / to, month / year), saved as one. Saving them
 * apart would mix a chosen month with a later default year.
 */
export function useSavedPair(
  scope: string,
  name: string,
  first: string,
  second: string,
  options?: SavedFilterOptions,
): [string, string, (first: string, second: string) => void] {
  const [pair, setPair] = useSavedFilter(scope, name, `${first}|${second}`, options);
  const [a = "", b = ""] = pair.split("|");
  const set = useCallback((x: string, y: string) => setPair(`${x}|${y}`), [setPair]);
  return [a, b, set];
}

/** Whether any filter of this scope is on, and a function that resets all of them. */
export function useSavedFilterScope(scope: string) {
  const session = usePanelSessionOptional()?.sessionId || "";
  const key = bucketKey(scope);
  const bucket = useSyncExternalStore(subscribe, () => read(key));
  const isFilter = (e: Entry) => !e.q && (!e.s || e.s === session);
  const active = Object.values(bucket).some((e) => isFilter(e) && !isExpired(e));
  const clear = () =>
    write(key, Object.fromEntries(Object.entries(read(key)).filter(([, e]) => !isFilter(e))));
  return { active, clear };
}
