import { useMain } from '../main/useMain.js';
import VersesSection from '../main/sections/VersesSection.jsx';
import VerseLibrary from './VerseLibrary.jsx';

export default function DesktopVersesRoute(props) {
  const { verseBrowseMode, user } = useMain();
  return verseBrowseMode ? <VerseLibrary key={user?.id} /> : <VersesSection {...props} />;
}
