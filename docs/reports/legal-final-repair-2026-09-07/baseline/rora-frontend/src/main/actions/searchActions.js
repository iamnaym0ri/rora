import toast from "react-hot-toast";

export function handleSearch(result, setSearchResult) {
  const { username, pfp, error, backgroundGif, title, placeHolder, name, id } = result;

  if (error && error === "blank") {
    toast.error("Please enter a username!");
    return;
  }

  if (error) {
    setSearchResult({ kind: "error", data: { error } });
  } else if (username || pfp) {
    setSearchResult({ kind: "user", data: { username, pfp } });
  } else if (title && name && id) {
    setSearchResult({
      kind: "verse",
      data: { backgroundGif, title, name, id },
    });
  } else {
    setSearchResult({
      kind: "placeholder",
      data: { placeHolder },
    });
  }
}
