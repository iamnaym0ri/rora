// Channel Hub account media picker — file-upload control for pfp /
// banner. Replaces the URL-only inputs the MVP overlay shipped with.
//
// Wraps `POST /verses/settings/profile-media` (the existing endpoint
// used by the broader settings UI) so the backend storage path stays
// consistent across surfaces. Preview-before-save: the local blob URL
// renders immediately and is replaced with the uploaded URL on success.
// Failed uploads surface inline so the user can retry without losing
// other unsaved changes.

import { useEffect, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import { ensureSafeUrl } from "./helpers.js";

const KIND_LABELS = {
  pfp: "Avatar",
  banner: "Banner",
};

export default function MediaPicker({
  kind,            // 'pfp' | 'banner'
  currentUrl,
  verseType,
  verseId,
  onUploaded,      // (url: string|null) => void  (null = removed)
  disabled = false,
  label,
  hidePreview = false,
}) {
  const inputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Revoke any blob URL we created when the component unmounts or the
  // next preview takes over. Falling out of scope without revoke leaks
  // memory in long-lived sessions.
  useEffect(() => () => {
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
  }, [previewUrl]);

  const displayUrl = previewUrl || ensureSafeUrl(currentUrl);
  const friendlyLabel = label || KIND_LABELS[kind] || kind;

  const handleChoose = () => {
    if (busy || disabled) return;
    inputRef.current?.click();
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // allow re-selecting the same file later
    if (!file) return;
    setError("");

    const blob = URL.createObjectURL(file);
    setPreviewUrl(blob);
    setBusy(true);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("verseType", verseType || "channel_hub");
      if (verseId != null) fd.append("verseId", String(verseId));
      fd.append("kind", kind);
      const res = await axios.post("/verses/settings/profile-media", fd);
      const uploaded = String(res?.data?.url || "").trim();
      if (!uploaded) throw new Error("No uploaded URL returned");
      // Revoke the local preview now that we have the real URL.
      URL.revokeObjectURL(blob);
      setPreviewUrl("");
      onUploaded?.(uploaded);
    } catch (err) {
      // Drop the optimistic preview so the user doesn't think the file
      // landed when it didn't.
      URL.revokeObjectURL(blob);
      setPreviewUrl("");
      const message = err?.response?.data?.error || err?.message || "Upload failed";
      setError(String(message));
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    if (busy || disabled) return;
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl("");
    }
    onUploaded?.(null);
  };

  return (
    <div className="v-ch-account-media-picker" data-kind={kind} data-busy={busy ? "true" : "false"}>
      <div className="v-ch-account-media-picker-label">{friendlyLabel}</div>
      {!hidePreview ? (
        <div className={`v-ch-account-media-picker-preview kind-${kind}`}>
          {displayUrl
            ? (kind === "banner"
                ? <div className="v-ch-account-media-picker-banner" style={{ backgroundImage: `url("${displayUrl}")` }} aria-label={`${friendlyLabel} preview`} />
                : <img src={displayUrl} alt={`${friendlyLabel} preview`} />)
            : <div className="v-ch-account-media-picker-empty">No image</div>}
        </div>
      ) : null}
      <div className="v-ch-account-media-picker-controls">
        <button type="button" className="v-sheet-btn secondary" onClick={handleChoose} disabled={busy || disabled}>
          {busy ? "Uploading..." : displayUrl ? "Replace" : "Upload"}
        </button>
        {displayUrl ? (
          <button type="button" className="v-sheet-btn ghost" onClick={handleClear} disabled={busy || disabled}>
            Remove
          </button>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={handleFile}
        />
      </div>
      {error ? <div className="v-sheet-error" data-role="media-error">{error}</div> : null}
    </div>
  );
}
