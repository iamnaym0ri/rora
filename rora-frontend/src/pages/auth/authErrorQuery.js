// Release 2.2.16 (owner brief 4): what a closed sign-in or sign-up banner removes from the URL.
/** The search string without the banner's `error` (and the provider/reason that only qualify it), or null if none. */
export function withoutErrorQuery(search) {
  const params = new URLSearchParams(search || "");
  if (!params.has("error")) return null;
  for (const key of ["error", "provider", "reason"]) params.delete(key);
  const next = params.toString();
  return next ? `?${next}` : "";
}
