export function extractContentText(input) {
  if (!input || typeof input !== "object") return "";

  const candidates = [
    input.text_payload,
    input.text_content,
    input.caption,
    input.text,
    input.content,
    input.body,
  ];

  const value = candidates.find((entry) => typeof entry === "string" && entry.trim());
  return String(value || "");
}

export function extractContentMedia(input) {
  if (!input || typeof input !== "object") return [];

  const candidates = [
    input.media_payload,
    input.media,
    input.attachments,
  ];

  const list = candidates.find((entry) => Array.isArray(entry)) || [];
  return list
    .map((entry) => {
      if (typeof entry === "string") {
        return { url: entry };
      }

      if (entry && typeof entry === "object") {
        return {
          url: entry.url || entry.src || entry.mediaUrl || "",
          type: entry.type || entry.kind || "",
        };
      }

      return { url: "" };
    })
    .filter((entry) => entry.url);
}
