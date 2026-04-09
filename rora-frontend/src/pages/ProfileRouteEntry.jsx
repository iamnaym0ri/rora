import { Navigate, useLocation } from "react-router-dom";
import LoadingState from "../components/LoadingState.jsx";
import MainShell from "../main/MainShell.jsx";
import ProfileSection from "../main/sections/ProfileSection.jsx";
import { getCurrentClientPath, withNextQuery } from "../main/utils/authNext.js";
import { useAuth } from "../useAuth.js";

export default function ProfileRouteEntry() {
  const location = useLocation();
  const { user, loading } = useAuth();
  const searchParams = new URLSearchParams(location.search || "");
  const shareMode = searchParams.get("share") === "1";

  if (loading) {
    return <LoadingState fullScreen />;
  }

  if (!user && !shareMode) {
    return <Navigate to={withNextQuery("/login?session=true", getCurrentClientPath())} replace />;
  }

  return <MainShell forcedActiveSection="profile" customStageContent={<ProfileSection />} />;
}
