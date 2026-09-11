import toast from "react-hot-toast";

export function extractApiErrorMessage(error, fallback = "Request failed.") {
  const data = error?.response?.data || {};
  if (typeof data?.message === "string" && data.message.trim()) {
    return data.message.trim();
  }
  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    const first = data.errors[0];
    if (typeof first === "string" && first.trim()) return first.trim();
    if (first && typeof first === "object") {
      const message = String(first.message || first.error || "").trim();
      if (message) return message;
    }
  }
  if (typeof error?.message === "string" && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}

export function toastApiError(error, fallback = "Request failed.") {
  toast.error(extractApiErrorMessage(error, fallback));
}

export default function SettingsToastErrors() {
  return null;
}
