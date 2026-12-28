/** Class timing and address shown on the website and the panel contact pages. */
export const ACADEMY_TIMING = "4:45 PM to 9:00 PM";
export const ACADEMY_ADDRESS =
  "Capital College Building, Service Road West, G-11/1, near G-11 Signal, Srinagar Highway, Islamabad";

/** Exact name of the academy's Google Maps listing; searching the address finds another place. */
const MAP_QUERY = encodeURIComponent("The Concept Academy Islamabad, G-11/1");
export const MAP_EMBED_URL = `https://www.google.com/maps?q=${MAP_QUERY}&z=17&output=embed`;
export const MAP_LINK_URL = `https://www.google.com/maps/search/?api=1&query=${MAP_QUERY}`;
