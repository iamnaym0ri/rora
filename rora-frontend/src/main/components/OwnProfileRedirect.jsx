import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../useAuth.js";

export default function OwnProfileRedirect() {
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const username = String(user?.username || "").replace(/^@/, "").trim();
    if (username) {
      navigate(`/profile/${encodeURIComponent(username)}`, { replace: true });
    } else {
      navigate("/main/feed", { replace: true });
    }
  }, [navigate, user?.username]);

  return null;
}
