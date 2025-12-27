import CardContain from "./MainComponents/CardContain";
import Contain from "./MainComponents/Contain";
import image1 from "./assets/starr.png"
import SearchBar from "./pages/Components/search";
import toast from "react-hot-toast";
import axios from "./axios.jsx";
import './App.css';
import Feed from "./pages/Feed.jsx";
import Messages from "./pages/Messages.jsx";
import Verses from "./pages/Verses.jsx";
import Overview from "./pages/Overview.jsx";
import Profile from "./pages/mProfile.jsx";
import Edit from "./pages/Edit.jsx";
import Tweet from "./pages/Tweet.jsx";
import MediaPost from "./pages/Post.jsx";
import Friends from "./pages/Friends.jsx";
import Comment from "./pages/Comments.jsx";
import Reply from "./pages/Reply.jsx";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./Auth";
import { useState, useEffect } from "react";
import { MessageS, ProfileIconS, OverviewS, PersonalS, SparkleIcon, Settings, XI } from "./assets/svg";

export default function App(){
    const [showResults, setShowResults] = useState(false);
    const [profilePic, setProfilePic] = useState();
    const [username, setUsername] = useState();
    const [imageData, setImageData] = useState(null);
    const [textData, setTextData] = useState(null);
    const [error, setError] = useState(null);
    const [friends, setFriends] = useState(false)
    const [previous, setPrevious] = useState(false);
    const [mutual, setMutual] = useState(false);
    const [content, setContent] = useState("Personal");
    const [userProfile, setUserProfile] = useState(false)
    const [edit, setEdit] = useState(false);
    const [openConfirm, setOpenConfirm] = useState(false);
    const [verseName, setVerseName] = useState(null)
    const [verseTitle, setVerseTitle] = useState(null)
    const [verseId, setVerseId] = useState(null)
    const [postType, setPostType] = useState(null);
    const [openFullProfile, setOpenFullProfile] = useState(false);
    const [friendsList, setFriendsList] = useState(false);
    const [clickable, setClickable] = useState(true);
    const {clickedMedia, setClickedMedia} = useState();
    const [render, setRender] = useState(false);
    const [interactions, setInter] = useState(null);
    const [share, setshare] = useState(null);


    const { user } = useAuth();
    const navigate = useNavigate();

    const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL || "https://i.pinimg.com/736x/83/bc/8b/83bc8b88cf6bc4b4e04d153a418cde62.jpg";

    let payLoad;

    useEffect(() => {
        clearStates();
    }, [content]);

    useEffect(() => {
        if (interactions) {
            console.log("Interactions updated:", interactions);
        }
    }, [interactions]);


    //This is a friend request notification that gets sent to the backend of user wants to befriend a user.
    //Contains user info and the username of said reciver to be proccesed in the backend
    const buildNotification = () => ({
        sender: user.id,
        senderU: user.username,
        senderPfp: user.pfp,
        reciver: username,
        type: "friend_request",
    });

    const clearStates = () => {
        setError(null);
        setProfilePic(null);
        setUsername(null);
        setImageData(null);
        setTextData(null);
        setVerseId(null);
        setVerseName(null);
        setVerseTitle(null)
        setShowResults(false);
    }

    const isolatedClear = () => {
        setVerseId(null);
        setVerseName(null);
        setVerseTitle(null);
        setShowResults(false)
    }

  //This is the function that executes via a prop when the search component finishes running.
  //This function displays the results of the search component and turns on states that are required.
    const handleSearch = ({username, pfp, error, backgroundGif, title, placeHolder, name, id}) => {
        console.log("HandleSearch Reached!");
        if(showResults){
            setShowResults(false);
        }
        if(error && error === "blank"){
            toast.error("Please enter a username!")
            return;
        }
        if(error){
            console.log("Handle Search error case");
            setShowResults(true);
            setError(error);
        }else if(username || pfp){
            console.log("Handle Search user case");
            setError(null);
            setProfilePic(pfp);
            setUsername(username);
            setShowResults(true);
        }else if(backgroundGif && title && name && id){
            console.log("Handle Search verse case");
            setError(null);
            setProfilePic(null)
            setUsername(null);
            setImageData(backgroundGif);
            setTextData(title);
            setVerseId(id);
            setVerseName(name);
            setVerseTitle(title);
            setShowResults(true);
        }else{
        console.log("Handle Search default case");
            setError(null);
            setProfilePic(null);
            setUsername(null);
            setImageData(null);
            setTextData(placeHolder);
            setShowResults(true);
        }
    }

  //This function runs when the handle search results are executed.
  //THis function inteprets the results of the backend and decided what states to turn on and off and what signals to send to the backend.
    const execute = async () => {
        console.log("execute function hit!");

        if(user.username === username){
            navigate("/app");
            return;
        }

        const same = await axios.get(`/shell/previousFrndReq?reciverU=${buildNotification().reciver}&senderId=${buildNotification().sender}&duplicate=${true}`);
        const senderSide = await axios.get(`/shell/previousFrndReq?reciverU=${buildNotification().reciver}&senderId=${buildNotification().sender}&other=${true}`);
        const previous = await axios.get(`/shell/previousFrndReq?reciverU=${buildNotification().reciver}&senderId=${buildNotification().sender}`);

        const previousArray = previous.data.previousReq;
        const sameArray = same.data.previousReq;
        const senderSideArray = senderSide.data.previousReq;

        console.log("Sender Side Array length: " , senderSideArray.length); //10
        console.log("Same Array Length: " , sameArray.length); //01
        console.log("Previous Array Lenght: " , previousArray.length);//12

        console.log(senderSideArray.length != 0 ? ("Sender Side Message: ", senderSideArray[0].message) : ("no message found in senderSideArray!"));
        console.log(sameArray.length != 0 ? ("Same Array Message: ", sameArray[0].message) : ("no message found in sameArray!")); 
        console.log(previousArray.length != 0 ? ("Previous Array Message: ", previousArray[0].message) : ("no message found in previousArray!")); 

        console.log(previousArray);

        if((senderSideArray.length != 0 && senderSideArray[0].type === "notify" && senderSideArray[0].friend_status != "removed") || (sameArray.length != 0 && sameArray[0].friend_status === "accepted")){
            setShowResults(true);
            navigate("/viewProfile", {state: {username: username.slice(0) }});
            return;
        }

        console.log("skipped!");

        if(sameArray.length != 0 && sameArray[0].friend_status != "removed"){
            //Reciver is trying to send friend request when one was already sent to them!
            console.log("friend request was already sent by the user!")
            setShowResults(false);
            setMutual(true);
            setFriends(true);
            console.log("Execution function done!");
        }else if(previousArray.length != 0 && previousArray[0].type != "friend_request_sender"  && previousArray[0].friend_status != "removed"){
            //User already sent a friend request!
            console.log(previousArray[0].friend_status);
            console.log(previousArray[0].type);
            console.log("Previous friend request found!");

            setShowResults(false);
            setPrevious(true);
            setFriends(true);
            console.log("Execution function done!");
        }else{
            //New friend request entirely!
            console.log("New Friend Request!");
            setShowResults(false);
            setFriends(true);
            console.log("Execution function done!");
        }
    }

  //This function sends notifications such as freind requests for now.
    const send = async () => {
        try {
            console.log("send function hit!");

            const response = await axios.post("/shell/notifications", { notification: buildNotification(), });

            if (response.status === 200 || response.status === 201) {
            console.log("Friend Request sent successfully!");
            setFriends(false);
            toast.success(response.data.message || "Friend request sent!", {
                duration: 5000
            });
            } else {
            console.log("Unexpected response status:", response.status);
            toast.error("Something went wrong. Try again.");
            }
        } catch (error) {
            console.error("Friend request error:", error);
            const msg = error.response?.data?.message || "Failed to send friend request.";
            toast.error(msg);
        }
    };

  //THis function accepts friend requests by sending signals to the backend to update data and database
    const addFriend = async () => {
        try {
            console.log("adding friend!");
            const result = await axios.post("/shell/friendsList", {friendU: username, user: user });
            if(result){
                console.log("Updating Friend Status tag");
                const result2 = await axios.post("/shell/updateTag", {id: username, state: "accept", idString: true});
                console.log("Backend call done!");
                console.log(result2);
                if(result2) {
                    setFriends(false);
                    setMutual(false)
                    console.log("Tag updated and accepted!");
                    toast.success(`${username} has been added to your Friends List✨`);
                }
                console.log("FUNCTION ADDfRIEND ENDED");
            }
        } catch (error) {
            console.error("Friend Adding Error:", error);
            const msg = error.response?.data?.message || "Failed to add frined.";
            toast.error(msg);
        }
    }

    const post = async ({ files, text, caption, hashtags, type }) => {
        console.log("post function has begun!");
        console.log("Type:", type);

        try {
            let result;

            if (type === "tweet") {
                // Tweets don't include files, so JSON is fine here
                result = await axios.post("/shell/upload", {
                    type,
                    tweet: text,
                    user,
                });
            } else {
                // Posts include media files → use FormData instead of JSON
                const formData = new FormData();

                // Append each file to the FormData
                if (files && files.length > 0) {
                    files.forEach(file => formData.append("media", file));
                }

                // Append other text fields
                formData.append("caption", caption || "");
                formData.append("hashtags", hashtags || "");
                formData.append("type", type);
                formData.append("user", JSON.stringify(user)); // send user info if needed

                result = await axios.post("/shell/upload", formData, {
                    headers: { "Content-Type": "multipart/form-data" },
                });
            }

            if (result) {
                setPostType(null);
                setRender(true);
                toast.success(
                    type === "tweet" ? "Successfully Tweeted!" : "Successfully Posted!"
                );
                console.log(result);
                console.log(result.data);
            }
        } catch (error) {
            setPostType(null);
            console.error("Posting error:", error);
            const msg = error.response?.data?.message || "Failed to post.";
            toast.error(msg);
        }
    };

    function getSearchConfig(content, userProfile) {
        if (userProfile) {
            return {
            placeholder: "Search",
            searchType: "profile",
            };
        }

        switch (content) {
            case "Personal":
                return { placeholder: "Search Users", searchType: "personal" };
            case "Messages":
                return { placeholder: "Search Friends", searchType: "messages" };
            case "Verses":
                return { placeholder: "Search Verses", searchType: "verses" };
            case "Overview":
                return { placeholder: "Search Accounts", searchType: "overview" };
            default:
                return { placeholder: "Search Users", searchType: "personal" };
        }
    }

    switch (content) {
        case "Personal":
            payLoad = <Feed reRender={render} clear={() => setRender(false)} interactions={(data) => setInter(data)} share={(data) => setshare(data)} />;
            break;
        case "Messages":
            payLoad = <Messages />;
            break;
        case "Verses":
            payLoad = <Verses open = {openConfirm} close = {() => setOpenConfirm(false)} clear={isolatedClear} versetitle={verseTitle} versename={verseName} verseid={verseId} />;
            break;
        case "Overview":
            payLoad = <Overview />;
            break;
        default:
            payLoad = <Feed />;
    }

    const { placeholder, searchType } = getSearchConfig(content, userProfile);
  
    return(
        <>
            {friends && 
                <Contain classN="displayBox" bgColor="transparent">
                    <Contain classN="messageCard" width="22%" height="55%" bgColor="#0a0a0adc">
                        {previous && <p style={{fontSize: 20}}>You've already sent a friend request to</p>}
                        <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="xxx-large" padding="10px" content={`@${username}`} />
                        <CardContain dataType="image" bgColor="black" width="200px" height="200px" shape="circle" upData={profilePic ? true : false} content={profilePic || DEFAULT_PFP_URL} />
                        {mutual && (
                            <>
                                <p style={{fontSize: 20}}>This user already sent you a friend request.<br/> Do You want to add them to the <br/> ✨Friends List✨?</p>
                                <Contain classN="userBoxC" width="100%" height="fit-content">
                                    <button className="sendBtn" onClick={addFriend}>Yes</button>
                                    <button className="cancelBtn" onClick={() => {setFriends(false), setMutual(false)}}>Cancel</button>
                                </Contain>
                            </>
                        )}
                        {previous && (
                            <>
                                <p style={{fontSize: 20}}>You will be notified if they accept😊</p>
                                <Contain classN="userboxc" width="100%" height="fit-content">
                                    <button className="sendBtn" onClick={() => {setFriends(false), setPrevious(false)}}>Ok👍</button>
                                </Contain>
                            </>
                        )}
                        {friends && !previous && !mutual && (
                            <>
                                <p style={{fontSize: 20}}>Send Friend Request?</p>
                                <Contain classN="userBoxC" width="100%" height="fit-content">
                                    <button className="sendBtn" onClick={send}>Send✨</button>
                                    <button className="cancelBtn" onClick={() => setFriends(false)}>Cancel</button>
                                </Contain>
                            </>
                        )}
                    </Contain>
                </Contain>
            }

            {edit && 
                <Contain classN="displayBox" bgColor="transparent">
                    <Edit close={() => {edit ? setEdit(false) : setEdit(true)}} />
                </Contain>
            }

            {friendsList && 
                <Contain classN="displayBox" bgColor="transparent">
                    <Friends close={() => setFriendsList(false)} />
                </Contain>
            }

            {postType && (
                postType === "tweet" ? 
                    <Contain classN="displayBox" bgColor="transparent">
                        <Tweet close={() => setPostType(null)} onPost={(data) => post(data)} /> 
                    </Contain>
                : 
                    <Contain classN="displayBox" bgColor="transparent">
                        <MediaPost close={() => setPostType(null)} onPost={(data) => post(data)} />
                    </Contain>
                )
            }

            {interactions && (
                interactions.post_type === "post" ?
                    <Contain classN="displayBox" bgColor="transparent" type={clickable ? "button" : ""} task={() => setInter(null)}>
                        <Comment post={interactions} enter={() => setClickable(false)} leave={() => setClickable(true)} />
                    </Contain>
                :
                    <Contain classN="displayBox" bgColor="transparent" type={clickable ? "button" : ""} task={() => setInter(null)}>
                        <Reply tweet={interactions} enter={() => setClickable(false)} leave={() => setClickable(true)} />
                    </Contain>
                )
            }

            {openFullProfile &&
                <Contain classN="displayBox" bgColor="transparent" type={clickable ? "button" : ""} task={() => setOpenFullProfile(false)}>
                    <div className="fullView" onMouseEnter={() => setClickable(false)} onMouseLeave={() => setClickable(true)}>
                        <Contain classN="userProfileBox" height="100%" bgColor="transparent">
                            <Profile adapt={true} openEdit={() => setEdit(true)} openFriendsList={() => setFriendsList(true)} postMedia={(type) => setPostType(type)} fullProfile={(media) => {setClickedMedia(media), console.log("This is clickedMedia", clickedMedia), setOpenFullProfile(true)}} clMedia={clickedMedia} />
                        </Contain>
                        <Contain classN="friendsBox" height="100%" bgColor="transparent">
                            <Friends close={() => setFriendsList(false)} adapt={true} />
                        </Contain>
                    </div>
                </Contain>
                
            }

            {showResults && (
                error ? 
                    <Contain classN="searchResults" width="25rem" height="fit-content">
                        <CardContain bgColor="#222020DC" width="25rem" height="30%" shape="rectangular" padding="10px" radius="9px" content={error} /> 
                    </Contain>
                : 
                profilePic || username ?
                    <Contain classN="searchResults nResults" width="25rem" height="fit-content" bgColor="#201e1eff" pad="10px" type ="button" task={execute}>
                        <CardContain dataType="image" bgColor="black" width="60px" height="60px" shape="circle" upData={profilePic ? true : false} content={profilePic || DEFAULT_PFP_URL} />
                        <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="x-large" padding="10px" content={`@${username}`} />
                    </Contain>
                :
                imageData && textData ?
                    <Contain classN="searchResults" width="25.1rem" height="fit-content" type="button" task={() => {setOpenConfirm(true), console.log("verse search clicked"), console.log(openConfirm)}}>
                        <CardContain background={imageData} width="25rem" height="30%" shape="rectangular" padding="10px" radius="9px" content={textData} /> 
                    </Contain>
                :
                    <Contain classN="searchResults" width="25rem" height="fit-content">
                        <CardContain bgColor="#222020DC" width="25rem" height="30%" shape="rectangular" padding="10px" radius="9px" content={textData} /> 
                    </Contain>
                )
            }

            <Contain classN={`baseStyle ${friends ? "blurred" : ""}`} width="100vw" height="100vh">
                <Contain classN="navBar" width="100%" height="100%" bgColor="#000000f5" pad="15px" >
                    <div className="navBarItemOne">
                        <CardContain bgColor="transparent" width="15rem" height="fit-content" padding="10px" shape="rectangular" size="xx-large" content={`Rora.${content}`}/>
                        <CardContain dataType="image" bgColor="black" dimensions="40px" padding="2px" border="1px solid rgba(255, 255, 255, 0.7)" shape="circle" type="button" route="/activity">
                            <SparkleIcon />
                        </CardContain>
                        <div className={"navResults"}>
                            <SearchBar onSearch={handleSearch} placeholder={placeholder} searchType={searchType} content={content} userO={user}/>
                        </div>
                    </div>
                    <Contain classN="contain" width="fit-content" height="fit-content">
                        <CardContain dataType="image" bgColor="#000000ff" border=" 1px solid rgb(255, 255, 255, 0.7)" dimensions="45px" margin="10px 0 0 0" shape="circle" type="button" route="/settings">
                            <Settings />
                        </CardContain>
                        <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size=".9rem" padding="5px" content="Settings"/>
                    </Contain>
                </Contain>

                <Contain classN="appContent" width="100%" height="100%">
                    <Contain classN={`shellPayload ${userProfile ? "sharedBasis" : "fullBasis"}`} width="100%" height="100%" bgColor="#000000">{payLoad}</Contain>
                    {userProfile && (
                        <Contain classN="userProfile" width="100%" height="100%" bgColor="#000000">
                            <Profile openEdit={() => setEdit(true)} openFriendsList={() => setFriendsList(true)} postMedia={(type) => setPostType(type)} fullProfile={(media) => setOpenFullProfile(true)} />
                        </Contain>
                    )}
                </Contain>
                
                <Contain classN="navigation" width="100%" height="100%" >
                    <Contain classN="containN" width="fit-content" >
                        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                            <CardContain dataType="image" bgColor="black" dimensions="55px" shape="circle" type="button" task ={() => {setContent("Personal"), console.log(content)}}>
                                <PersonalS/>
                            </CardContain>
                        </Contain>
                        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                            <CardContain dataType="image" bgColor="black" dimensions="55px" shape="circle" type="button"  task ={() => {setContent("Messages"), console.log(content)}}>
                                <MessageS />
                            </CardContain>
                        </Contain>
                        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                            <CardContain dataType="image" bgColor="black" dimensions="70px" shape="circle" content={image1} type="button"  task ={() => {setContent("Verses"), console.log(content)}}/>
                        </Contain>
                        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                            <CardContain dataType="image" bgColor="black" dimensions="55px" shape="circle" type="button"  task ={() => {setContent("Overview"), console.log(content)}}>
                                <OverviewS />
                            </CardContain>
                        </Contain>
                        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                            <CardContain dataType="image" bgColor="black" dimensions="55px" shape="circle" type="button" task ={() => {(userProfile != true ? setUserProfile(true) : setUserProfile(false)), console.log(content)}}>
                                <ProfileIconS />
                            </CardContain>
                        </Contain>
                    </Contain>
                </Contain>
            </Contain>
        </>
    );
}