import Verses from "../../pages/Verses.jsx";
import { useMain } from "../useMain.js";

export default function VersesSection() {
  const { searchResult, clearSearch } = useMain();

  const verseData = searchResult?.kind === "verse" ? searchResult.data : null;

  return (
    <Verses
      open={verseData != null}
      close={clearSearch}
      clear={clearSearch}
      versetitle={verseData?.title}
      versename={verseData?.name}
      verseid={verseData?.id}
    />
  );
}
