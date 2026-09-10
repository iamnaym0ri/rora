import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { describeOAuthError } from "../main/utils/oauthErrorCopy.js";

/**
 * Spotify hands the browser back here after the consent screen.
 *
 * Everything a person sees on this page comes from `oauthErrorCopy.js`. The
 * page used to print whatever the backend said — "Spotify OAuth error:
 * access_denied", "Invalid OAuth state", "Missing Spotify callback parameters"
 * — so the most ordinary outcome of all, pressing Cancel on Spotify's screen,
 * read like a crash report.
 */
function noticeFor(code) {
  return describeOAuthError(code, "spotify");
}

export default function SpotifyConnectorCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState("loading");
  const [notice, setNotice] = useState({ title: "Connecting Spotify", message: "Hold on while we finish connecting your Spotify account." });
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const code = String(searchParams.get("code") || "").trim();
    const state = String(searchParams.get("state") || "").trim();
    const providerError = String(searchParams.get("error") || "").trim().toLowerCase();

    const fail = (failureCode) => {
      const copy = noticeFor(failureCode);
      setStatus("error");
      setNotice(copy);
      toast.error(copy.message, { id: `spotify-${failureCode}` });
    };

    // Cancelling on Spotify's screen redirects here with ?error= and no code.
    // It is a choice, not a fault, so it never reads as a failed request.
    if (providerError) {
      const cancelled = providerError === "access_denied" || providerError === "user_cancelled_login";
      fail(cancelled ? "connector_cancelled" : "connector_provider_refused");
      return;
    }

    if (!code || !state) {
      fail("connector_incomplete_return");
      return;
    }

    const run = async () => {
      try {
        const res = await axios.get("/rora/main/connectors/spotify/callback", {
          params: { code, state },
        });

        setStatus("success");
        setNotice({
          title: "Spotify connected",
          message: res?.data?.externalUsername
            ? `Connected as ${res.data.externalUsername}. Taking you back…`
            : "Your Spotify account is connected. Taking you back…",
        });
        toast.success("Spotify connected.");

        window.setTimeout(() => {
          navigate("/app", { replace: true });
        }, 900);
      } catch (err) {
        // The backend names the failure with a code; its `error` text is a
        // fallback for API callers and is never shown here.
        fail(String(err?.response?.data?.code || "").trim() || "connector_failed");
      }
    };

    void run();
  }, [navigate, searchParams]);


  return (
    <section className="main-section main-profile-section">
      <div className={`main-empty-state${status === "error" ? " is-error" : ""}`}>
        {status === "loading" ? <Loader2 size={16} className="spin" /> : null}
        {status === "success" ? <CheckCircle2 size={16} /> : null}
        {status === "error" ? <XCircle size={16} /> : null}
        <p><strong>{notice.title}</strong></p>
        <p>{notice.message}</p>
        {status !== "loading" ? (
          <button type="button" onClick={() => navigate("/app", { replace: true })}>
            {status === "error" ? "Back to Rora" : "Return to app"}
          </button>
        ) : null}
      </div>
    </section>
  );
}
