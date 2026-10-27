// Stage 2 (owner, 23 Oct): one Command Panel icon on every Verse and tier,
// the desktop's >_ terminal glyph. Every Verse header and the floating
// launcher render this, inside a 44px circle that each Verse paints with its
// own tokens.
import { Terminal } from "lucide-react";
import "../../verseCommandIcon.css";

export default function VerseCommandIcon() {
  return <Terminal className="rora-cmd-glyph" size={20} strokeWidth={2} aria-hidden="true" />;
}
