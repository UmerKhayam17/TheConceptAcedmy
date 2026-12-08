import { useCallback } from "react";
import { useNavigate } from "react-router-dom";

/**
 * Phone-app back button: go one screen back; only when there is no earlier screen in this
 * app session (e.g. opened from a notification or a fresh start) go to `fallback` (home).
 */
export function useAppBack(fallback: string) {
  const navigate = useNavigate();
  return useCallback(() => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}
