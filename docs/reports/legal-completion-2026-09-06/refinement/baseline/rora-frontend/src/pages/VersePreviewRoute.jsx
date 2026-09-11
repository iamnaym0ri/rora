import LoadingState from "../components/LoadingState.jsx";
import MainShell from "../main/MainShell.jsx";
import { useAuth } from "../useAuth.js";
import VersePreviewPage from "./VersePreviewPage.jsx";

export default function VersePreviewRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return <LoadingState fullScreen />;
  }

  if (!user) {
    return <VersePreviewPage embeddedShell={false} />;
  }

  return (
    <MainShell
      forcedActiveSection="verses"
      customStageContent={<VersePreviewPage embeddedShell />}
    />
  );
}
