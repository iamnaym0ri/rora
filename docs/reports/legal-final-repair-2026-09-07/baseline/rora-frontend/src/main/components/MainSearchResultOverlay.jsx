import Contain from "../../MainComponents/Contain.jsx";
import CardContain from "../../MainComponents/CardContain.jsx";

export default function MainSearchResultOverlay({
  showResults,
  error,
  profilePic,
  username,
  imageData,
  textData,
  onUserClick,
  onVerseClick,
  defaultPfpUrl,
}) {
  if (!showResults) return null;

  if (error) {
    return (
      <Contain classN="searchResults" width="25rem" height="fit-content">
        <CardContain bgColor="#222020DC" width="25rem" height="30%" shape="rectangular" padding="10px" radius="9px" content={error} />
      </Contain>
    );
  }

  if (profilePic || username) {
    return (
      <Contain classN="searchResults nResults" width="25rem" height="fit-content" bgColor="#201e1eff" pad="10px" type="button" task={onUserClick}>
        <CardContain dataType="image" bgColor="black" width="60px" height="60px" shape="circle" upData={!!profilePic} content={profilePic || defaultPfpUrl} />
        <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="x-large" padding="10px" content={`@${username}`} />
      </Contain>
    );
  }

  if (textData) {
    return (
      <Contain classN="searchResults" width="25.1rem" height="fit-content" type="button" task={onVerseClick}>
        <CardContain
          background={imageData || undefined}
          bgColor={imageData ? undefined : "#222020DC"}
          width="25rem"
          height="30%"
          shape="rectangular"
          padding="10px"
          radius="9px"
          content={textData}
        />
      </Contain>
    );
  }

  return (
    <Contain classN="searchResults" width="25rem" height="fit-content">
      <CardContain bgColor="#222020DC" width="25rem" height="30%" shape="rectangular" padding="10px" radius="9px" content={textData} />
    </Contain>
  );
}
