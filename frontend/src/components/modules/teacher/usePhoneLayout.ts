import { useEffect, useState } from "react";

const PHONE_QUERY = "(max-width: 767px)";

/** True on phone-width screens (same breakpoint as the bottom tab bar). */
export function usePhoneLayout() {
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia(PHONE_QUERY).matches);
  useEffect(() => {
    const mql = window.matchMedia(PHONE_QUERY);
    const onChange = () => setPhone(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return phone;
}
