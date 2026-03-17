const DEFAULT_API_URL = import.meta.env.DEV
  ? "/waitlist"
  : "https://api.rorasocial.com/waitlist";

const WAITLIST_API_URL = String(
  import.meta.env.VITE_WAITLIST_API_URL || DEFAULT_API_URL
).trim();

const GENERIC_RETRY_MESSAGE =
  "Something went wrong on our side. Please try again in a moment.";
const RATE_LIMIT_MESSAGE =
  "A few too many attempts hit at once. Give it a little time, then try again.";

function cleanField(value) {
  return String(value || "").trim();
}

function normalizeHandle(handle) {
  const trimmed = cleanField(handle);
  if (!trimmed) return "";
  return trimmed.startsWith("@") ? trimmed.slice(1) : trimmed;
}

function toPayload(fields) {
  return {
    email: cleanField(fields.email),
    name: cleanField(fields.name),
    instagram_handle: normalizeHandle(fields.instagram_handle),
    reason: cleanField(fields.reason),
  };
}

async function readJsonSafely(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function submitWaitlistSignup(fields) {
  try {
    const response = await fetch(WAITLIST_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(toPayload(fields)),
    });

    const data = await readJsonSafely(response);

    if (response.status === 201 && data.success === true) {
      return { ok: true };
    }

    if (response.status === 200 && data.already_registered === true) {
      return { ok: true };
    }

    if (response.status === 400) {
      return {
        ok: false,
        message: String(data.error || "Please check your details and try again."),
      };
    }

    if (response.status === 429) {
      return {
        ok: false,
        message: RATE_LIMIT_MESSAGE,
      };
    }

    return {
      ok: false,
      message: GENERIC_RETRY_MESSAGE,
    };
  } catch {
    return {
      ok: false,
      message: GENERIC_RETRY_MESSAGE,
    };
  }
}

export { WAITLIST_API_URL };
