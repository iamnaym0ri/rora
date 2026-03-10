import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import axios from "../axios.jsx";

export default function SpotifyConnectorCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("Connecting Spotify...");
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const code = String(searchParams.get("code") || "").trim();
    const state = String(searchParams.get("state") || "").trim();

    if (!code || !state) {
      setStatus("error");
      setMessage("Missing Spotify callback parameters.");
      toast.error("Spotify callback is missing required parameters.");
      return;
    }

    const run = async () => {
      try {
        const res = await axios.get("/rora/main/connectors/spotify/callback", {
          params: { code, state },
        });

        setStatus("success");
        setMessage(String(res?.data?.message || "Spotify connected."));
        toast.success("Spotify connected.");

        window.setTimeout(() => {
          navigate("/app", { replace: true });
        }, 700);
      } catch (err) {
        const nextMessage = String(
          err?.response?.data?.error ||
          err?.response?.data?.message ||
          "Spotify connection failed."
        );
        setStatus("error");
        setMessage(nextMessage);
        toast.error(nextMessage);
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
        <p>{message}</p>
        {status !== "loading" ? (
          <button type="button" onClick={() => navigate("/app", { replace: true })}>
            Return to app
          </button>
        ) : null}
      </div>
    </section>
  );
}
