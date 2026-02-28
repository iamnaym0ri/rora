import { useEffect, useMemo, useState } from "react";
import { SearchIcon } from "../../assets/svg.jsx";
import axios from "../../axios.jsx";
import "../../index.css";
import { getVersePreviews } from "../../../previews.js";

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

function findVerseVisual(previews = [], verseType) {
  const key = normalize(verseType);
  return (
    previews.find((preview) => normalize(preview?.name) === key) ||
    previews.find((preview) => normalize(preview?.searchName).includes(key)) ||
    null
  );
}

export default function SearchBar({ onSearch, userO, placeholder, searchType, content }) {
  const [query, setQuery] = useState("");
  const previews = useMemo(() => (userO ? getVersePreviews(userO) : []), [userO]);

  useEffect(() => {
    setQuery("");
  }, [content]);

  const handleSearch = async () => {
    const clean = query.trim();
    if (!clean) {
      onSearch({ error: "blank" });
      return;
    }

    try {
      if (searchType === "verses") {
        const res = await axios.get("/rora/main/verses/search", {
          params: { q: clean },
        });
        const match = (res.data.matches || [])[0];
        if (!match) {
          onSearch({ error: "No verses found" });
          return;
        }

        const visual = findVerseVisual(previews, match.verseType);
        onSearch({
          backgroundGif: visual?.backGroundSearch || null,
          title: match.title || `${match.verseType} Verse`,
          id: match.verseType,
          name: match.verseType,
        });
        return;
      }

      if (searchType === "messages") {
        const res = await axios.get("/rora/main/messages/contacts", {
          params: { q: clean },
        });
        const contact = (res.data.contacts || [])[0];
        if (!contact) {
          onSearch({ error: "No friend contacts found" });
          return;
        }
        onSearch({ username: contact.username, pfp: contact.pfp });
        return;
      }

      const response = await axios.post("/rora/main/pullUser", {
        identifier: clean,
      });
      const foundUser = response.data?.fUser;

      if (!foundUser) {
        onSearch({ error: "Sorry, User Not Found😔" });
        return;
      }

      onSearch({ username: foundUser.username, pfp: foundUser.pfp });
    } catch (error) {
      if (error?.response?.status === 404) {
        onSearch({ error: "Sorry, User Not Found😔" });
      } else {
        console.error("Search failed:", error);
        onSearch({ error: "Search Not Found" });
      }
    }
  };

  return (
    <div className="search-bar">
      <SearchIcon />
      <input
        type="text"
        placeholder={placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleSearch()}
      />
      <button className="search-btn" onClick={handleSearch}>
        Search
      </button>
    </div>
  );
}
