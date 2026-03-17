import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";

function buildOtpAuthUri(username, secret) {
  const label = encodeURIComponent(`Rora Privileged:${username}`);
  const issuer = encodeURIComponent("Rora Privileged");
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${issuer}`;
}

export default function QrSecretPanel({ username, secret, title, onDismiss }) {
  const [qrSrc, setQrSrc] = useState("");
  const [error, setError] = useState("");

  const otpAuthUri = useMemo(() => buildOtpAuthUri(username, secret), [secret, username]);

  useEffect(() => {
    let cancelled = false;

    QRCode.toDataURL(otpAuthUri, {
      margin: 1,
      width: 240,
      color: {
        dark: "#D8E4F5",
        light: "#0B0F14",
      },
    })
      .then((nextQrSrc) => {
        if (!cancelled) {
          setQrSrc(nextQrSrc);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Unable to render QR code.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [otpAuthUri]);

  return (
    <div className="secret-panel">
      <div className="secret-panel__content">
        <h3>{title}</h3>
        <p className="secret-panel__warning">You will not see this again.</p>
        {qrSrc ? (
          <img className="secret-panel__qr" src={qrSrc} alt={`TOTP QR code for ${username}`} />
        ) : (
          <div className="secret-panel__qr secret-panel__qr--placeholder">
            {error || "Rendering QR code…"}
          </div>
        )}
        <label className="field">
          <span>Secret</span>
          <textarea readOnly value={secret} rows={3} />
        </label>
      </div>
      <div className="secret-panel__actions">
        <button type="button" className="button button--accent" onClick={onDismiss}>
          Confirm and dismiss
        </button>
      </div>
    </div>
  );
}
