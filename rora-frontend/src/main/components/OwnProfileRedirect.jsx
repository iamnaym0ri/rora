import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../../useAuth.js";
import { MAIN_HOME_PATH } from "../utils/mainHome.js";

export default function OwnProfileRedirect() {
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const username = String(user?.username || "").replace(/^@/, "").trim();
    if (username) {
      navigate(`/profile/${encodeURIComponent(username)}`, { replace: true });
    } else {
      navigate(MAIN_HOME_PATH, { replace: true });
    }
  }, [navigate, user?.username]);

  return null;
}
