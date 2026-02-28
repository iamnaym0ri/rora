import Feed from "../pages/Feed.jsx";
import Messages from "../pages/Messages.jsx";
import Verses from "../pages/Verses.jsx";
import Overview from "../pages/Overview.jsx";

export function getMainPayload({
  content,
  render,
  clearFeedRefresh,
  setInter,
  onSharePost,
  openConfirm,
  closeConfirm,
  clearVerseSearch,
  verseTitle,
  verseName,
  verseId,
}) {
  switch (content) {
    case "Personal":
      return (
        <Feed
          reRender={render}
          clear={clearFeedRefresh}
          interactions={(data) => setInter(data)}
          share={onSharePost}
        />
      );
    case "Messages":
      return <Messages />;
    case "Verses":
      return (
        <Verses
          open={openConfirm}
          close={closeConfirm}
          clear={clearVerseSearch}
          versetitle={verseTitle}
          versename={verseName}
          verseid={verseId}
        />
      );
    case "Overview":
      return <Overview />;
    default:
      return (
        <Feed
          reRender={render}
          clear={clearFeedRefresh}
          interactions={(data) => setInter(data)}
          share={onSharePost}
        />
      );
  }
}
