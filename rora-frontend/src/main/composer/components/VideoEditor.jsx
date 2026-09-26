import ProtectedVideo from "../../../components/media/ProtectedVideo.jsx";
import { useRef, useState } from "react";
import { Camera } from "lucide-react";

function toTimeDisplay(seconds = 0) {
  const safe = Math.max(0, Number(seconds || 0));
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

async function captureVideoFrame(video) {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    throw new Error("Video frame unavailable.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");

  ctx.drawImage(video, 0, 0, width, height);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("Failed to capture frame.");

  return {
    blob,
    file: new File([blob], `cover-${Date.now()}.jpg`, { type: "image/jpeg", lastModified: Date.now() }),
  };
}

function parseSeconds(value) {
  const next = Number(value);
  if (!Number.isFinite(next) || next < 0) return null;
  return next;
}

function toMetaSeconds(trim = {}, cover = null) {
  const start = parseSeconds(trim?.start);
  const end = parseSeconds(trim?.end);
  const coverTime = parseSeconds(cover?.time);
  return {
    start,
    end: Number.isFinite(end) && Number.isFinite(start) && end <= start ? null : end,
    coverTime,
  };
}

export default function VideoEditor({ asset, cover, onChooseCover, trim, onTrimChange }) {
  const [previewFilter, setPreviewFilter] = useState(100);
  const [currentTime, setCurrentTime] = useState(0);
  const videoRef = useRef(null);
  const videoMeta = toMetaSeconds(trim, cover);

  if (!asset) {
    return (
      <div className="main-composer-empty-state">
        <p>Select a video to edit.</p>
      </div>
    );
  }

  return (
    <div className="main-composer-video-editor">
      <div className="main-composer-editor-preview">
        <ProtectedVideo
          ref={videoRef}
          src={asset.previewUrl}
          controls
          playsInline
          onLoadedMetadata={(event) => {
            const media = event.currentTarget;
            const seekTo = videoMeta.coverTime ?? videoMeta.start;
            if (Number.isFinite(seekTo) && seekTo > 0) {
              try { media.currentTime = seekTo; } catch { /* ignore */ }
            }
          }}
          onPlay={(event) => {
            const media = event.currentTarget;
            if (Number.isFinite(videoMeta.start) && media.currentTime < Math.max(0, videoMeta.start - 0.05)) {
              try { media.currentTime = videoMeta.start; } catch { /* ignore */ }
            }
          }}
          onTimeUpdate={(event) => {
            const media = event.currentTarget;
            setCurrentTime(media.currentTime || 0);
            if (Number.isFinite(videoMeta.end) && media.currentTime >= videoMeta.end) {
              media.pause();
              const fallback = Number.isFinite(videoMeta.start) ? videoMeta.start : 0;
              try { media.currentTime = fallback; } catch { /* ignore */ }
            }
          }}
          style={{ filter: `saturate(${previewFilter}%)` }}
        />
      </div>

      <div className="main-composer-video-controls">
        <div className="main-composer-video-row">
          <p>Cover Frame</p>
          <button
            type="button"
            className="main-composer-nav-btn"
            onClick={async () => {
              if (!videoRef.current) return;
              try {
                const frame = await captureVideoFrame(videoRef.current);
                const url = URL.createObjectURL(frame.blob);
                onChooseCover?.({
                  file: frame.file,
                  blob: frame.blob,
                  url,
                  time: videoRef.current.currentTime || 0,
                });
              } catch {
                // keep quiet, parent handles toast if desired
              }
            }}
          >
            <Camera size={14} />
            <span>Capture Current Frame</span>
          </button>
          <small>{toTimeDisplay(currentTime)}</small>
        </div>

        {cover?.url ? (
          <div className="main-composer-video-cover-preview">
            <img src={cover.url} alt="Video cover" />
            <small>Cover captured at {toTimeDisplay(cover.time || 0)}</small>
          </div>
        ) : (
          <small>No cover selected yet.</small>
        )}

        <label className="main-composer-range-row">
          <span>Preview filter (preview-only)</span>
          <input
            type="range"
            min={70}
            max={160}
            step={1}
            value={previewFilter}
            onChange={(event) => setPreviewFilter(Number(event.target.value))}
            aria-label="Adjust preview intensity to quickly test video tone."
          />
          <small>{previewFilter}%</small>
        </label>

        <div className="main-composer-setting-block">
          <p>Trim Hints (seconds)</p>
          <div className="main-composer-inline-grid">
            <label>
              <span>Start (sec)</span>
              <input
                type="number"
                min={0}
                step={0.1}
                value={trim?.start ?? ""}
                onChange={(event) => onTrimChange?.({ ...trim, start: event.target.value })}
              />
            </label>
            <label>
              <span>End (sec)</span>
              <input
                type="number"
                min={0}
                step={0.1}
                value={trim?.end ?? ""}
                onChange={(event) => onTrimChange?.({ ...trim, end: event.target.value })}
              />
            </label>
          </div>
          <small>Playback uses trim hints locally and sends them as metadata on publish.</small>
        </div>
      </div>
    </div>
  );
}
