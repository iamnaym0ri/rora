import toast from "react-hot-toast";

// Release 2.2.19 (owner item 19): the Verse lifecycle routes answer `{ error }`, not `{ message }`; reading only
// `message` fell through to axios's own "Request failed with status code 409" when Archive or Restore was refused.
export function extractApiErrorMessage(error, fallback = "Request failed.") {
  const data = error?.response?.data || {};
  if (typeof data?.message === "string" && data.message.trim()) {
    return data.message.trim();
  }
  if (typeof data?.error === "string" && data.error.trim()) {
    return data.error.trim();
  }
  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    const first = data.errors[0];
    if (typeof first === "string" && first.trim()) return first.trim();
    if (first && typeof first === "object") {
      const message = String(first.message || first.error || "").trim();
      if (message) return message;
    }
  }
  // A transport failure has no server sentence; the caller's own words read better than axios's.
  return fallback;
}

export function toastApiError(error, fallback = "Request failed.") {
  toast.error(extractApiErrorMessage(error, fallback));
}

export default function SettingsToastErrors() {
  return null;
}
