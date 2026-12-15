import { useLocation, useNavigate } from "react-router-dom";

/** True on admin panel pages only (teacher / parent sides keep their own navigation). */
export function useIsAdminPanel() {
  const { pathname } = useLocation();
  return pathname.startsWith("/panel/admin");
}

/**
 * One step back — like the browser's back button. When there is no earlier page in this tab
 * (link opened directly, new tab, after refresh on first page) it goes to `fallback` instead.
 */
export function useOneStepBack(fallback: string) {
  const navigate = useNavigate();
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}
