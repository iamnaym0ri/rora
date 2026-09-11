import Contain from "../../MainComponents/Contain.jsx";
import CardContain from "../../MainComponents/CardContain.jsx";

export default function FriendRequestModal({
  open,
  previous,
  mutual,
  username,
  profilePic,
  onAcceptMutual,
  onSend,
  onClose,
  onClosePrevious,
  defaultPfpUrl,
}) {
  if (!open) return null;

  return (
    <Contain classN="displayBox" bgColor="transparent">
      <Contain classN="messageCard" width="22%" height="55%" bgColor="#0a0a0adc">
        {previous && <p style={{ fontSize: 20 }}>You've already sent a friend request to</p>}
        <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="xxx-large" padding="10px" content={`@${username}`} />
        <CardContain dataType="image" bgColor="black" width="200px" height="200px" shape="circle" upData={!!profilePic} content={profilePic || defaultPfpUrl} />

        {mutual && (
          <>
            <p style={{ fontSize: 20 }}>This user already sent you a friend request.<br /> Do You want to add them to the <br /> ✨Friends List✨?</p>
            <Contain classN="userBoxC" width="100%" height="fit-content">
              <button className="sendBtn" onClick={onAcceptMutual}>Yes</button>
              <button className="cancelBtn" onClick={onClose}>Cancel</button>
            </Contain>
          </>
        )}

        {previous && (
          <>
            <p style={{ fontSize: 20 }}>You will be notified if they accept😊</p>
            <Contain classN="userboxc" width="100%" height="fit-content">
              <button className="sendBtn" onClick={onClosePrevious}>Ok👍</button>
            </Contain>
          </>
        )}

        {!previous && !mutual && (
          <>
            <p style={{ fontSize: 20 }}>Send Friend Request?</p>
            <Contain classN="userBoxC" width="100%" height="fit-content">
              <button className="sendBtn" onClick={onSend}>Send✨</button>
              <button className="cancelBtn" onClick={onClose}>Cancel</button>
            </Contain>
          </>
        )}
      </Contain>
    </Contain>
  );
}
