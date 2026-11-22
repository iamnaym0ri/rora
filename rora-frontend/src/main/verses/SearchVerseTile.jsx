import { useProtectedMedia } from "../../platform/useProtectedMedia.js";
import { searchTileBackground } from "./searchTileBackground.js";

// A Verse in Main's search results, its preview picture behind it (refinement
// list 03 A4). The picture goes through the media loader, like the shell and
// profile backgrounds (list 02 follow-up): the phones keep it in their
// persistent media cache across launches, where a raw CSS url() was fetched
// again after every cold start. On the web the loader hands back the URL
// itself; a picture the loader cannot get falls back to the URL, as before.
const SHADE = "linear-gradient(132deg, rgba(4,7,10,.64), rgba(4,7,10,.82))";

export default function SearchVerseTile({ previewUrl = "", className, children }) {
  const media = useProtectedMedia(previewUrl || "", { kind: "image" });
  const picture = searchTileBackground(previewUrl, media);
  return (
    <article className={className}
      style={previewUrl ? { backgroundImage: picture ? `${SHADE}, url("${picture}")` : SHADE } : undefined}>
      {children}
    </article>
  );
}
