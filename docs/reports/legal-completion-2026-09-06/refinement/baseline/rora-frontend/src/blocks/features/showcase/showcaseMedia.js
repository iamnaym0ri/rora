// SHOWCASE — media URL resolver. Kept out of the pure (node-tested) work adapter
// because it reads the Vite env. Resolves a relative media path against the API
// base; passes through absolute/blob/data URLs untouched.

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

export function resolveMediaUrl(url) {
  if (!url) return "";
  const value = String(url);
  if (/^https?:\/\//i.test(value) || value.startsWith("blob:") || value.startsWith("data:")) {
    return value;
  }
  if (!API_BASE) return value;
  return value.startsWith("/") ? `${API_BASE}${value}` : `${API_BASE}/${value}`;
}
