// Release 2.2.19k (owner, 19 Nov: E5): a shared profile's link-preview picture. 2.2.19n (owner, 20 Nov: N24): "the pfp
// should be in the center then the Display name below it then the username while the entire background is the banner
// image". Pure black where there is no banner (or it fails to load); the black default avatar where there is no picture.
import { useState } from "react";
import { DEFAULT_PFP_URL } from "../main/utils/profileDefaults.js";
import { profilePreviewFields } from "./linkPreviewModel.js";

// A long name is drawn smaller rather than cut short.
function nameScale(text) {
  const length = Array.from(String(text || "")).length;
  if (length > 24) return 0.7;
  if (length > 16) return 0.85;
  return 1;
}

export default function ProfilePreviewCard({ model, width, height }) {
  const { displayName, username, pfp, banner } = profilePreviewFields(model);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [pfpFailed, setPfpFailed] = useState(false);
  const showBanner = Boolean(banner) && !bannerFailed;
  const unit = Math.min(width, height) / 100;
  return (
    <div
      className={`rora-link-preview-profile${showBanner ? " has-banner" : ""}`}
      style={{ "--pv-unit": `${unit}px`, "--pv-name-scale": nameScale(displayName) }}
      data-role="link-preview-profile"
    >
      {showBanner ? <img className="rora-link-preview-profile-banner" src={banner} alt="" onError={() => setBannerFailed(true)} /> : null}
      <div className="rora-link-preview-profile-identity">
        <img
          className="rora-link-preview-profile-pfp"
          src={pfp && !pfpFailed ? pfp : DEFAULT_PFP_URL}
          alt=""
          onError={() => setPfpFailed(true)}
        />
        <div className="rora-link-preview-profile-names">
          <strong>{displayName}</strong>
          <span>@{username}</span>
        </div>
      </div>
    </div>
  );
}
