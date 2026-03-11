import { Elipse, DotI , XI} from "../assets/svg"
import CardContain from "../MainComponents/CardContain"
import Contain from "../MainComponents/Contain"
import { useCallback, useEffect, useState } from "react"
import { useAuth } from "../useAuth.js"
import toast from "react-hot-toast"
import axios from "../axios.jsx"
import LoadingState from "../components/LoadingState.jsx";
import "../index.css";

export default function Friends({close, adapt}){
    const { user } = useAuth();
    const [friends, setFriends] = useState([]);
    const [menu, setMenu] = useState(null);
    const [eclipseHovering, setEclipseHovering] = useState(false);
    const [adjust, setAdjust] = useState(false);
    const [removeFr, setRemoveFr] = useState(false);
    const [current, setCurrent] = useState({});
    const [friendUsername, setFriendUsername] = useState();

    const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL || "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";

    //This function fetches friends from the backend in tha database.
    const fetchFreinds = useCallback(async () => {
        //First checks if user.id exists which indicats if session is active or not.
        if (!user?.id) {
            console.log("Skipping fetchFriends, no user yet");
            return;
        }
        try {
            console.log("Pulling Friends...");
            const result = await axios.get("/rora/main/friends");
            const myFriends = result.data.friends;

            console.log("Friends have been successfully pulled: ", myFriends);

            //Backend sends array so this if statement checks if array has any data then runs it through a proccesing function
            if (myFriends.length > 0) {
                console.log("Pulling friends data now...");
                fetchFriendsData(myFriends);
            }
        } catch (error) {
            console.error("Failed to pull friends and set friends state: ", error);
        }
    }, [user?.id]);

    //A prccesing function that pulls actual user data(pfp, bio etc) of each freind from the backend using the array thats passed. 
    //This information is needed to display friends on the friends list page.
    const fetchFriendsData = async (friendsArray) => {
        const userFriendsData = await Promise.all(
            friendsArray.map(friend => axios.post("/rora/main/pullUser", { identifier: friend.friend_id }).then(res => res.data.fUser))
        );

        console.log("Friends data pulled:", userFriendsData);

        setFriends(userFriendsData);
    };

    //This is the remove friend function...pretty self explanitory.
    const removeFriend = async () => {
        if (!user?.id) {
            console.log("Skipping removeFriend, no user yet");
            return;
        }
        try {
            setFriends(prev => prev.filter(f => f.username !== current.uUsername));
            console.log("Removing friend");
            console.log(current);

            const result = await axios.post("/rora/main/remove", {
                friendUsername: current.uUsername,
                id: user.id,
            });

            if (result) {
                console.log("Remove frien result was truthy!");
                toast.success(`You and @${current.uUsername} are no longer friends.`);
            } else {
                toast.error("Something went wrong while removing friends!");
            }
        } catch (error) {
            console.log("Something went wrong while removing friend❌");
            console.error("Remove friend failure: ", error);

            if (error.response && error.response.status === 500) {
                const backendMessage = error.response.data?.message || "Server error occurred.";
                toast.error(backendMessage);
                console.log(backendMessage);
            } else if (error.response?.data?.message) {
                toast.error(error.response.data.message);
            } else {
                toast.error("Unexpected error occurred while removing friend.");
            }
            await fetchFreinds();
        }
    };

    //Use effect that fetches friends from the backend.
    useEffect(() =>{
        if(!user?.id) return;
        fetchFreinds();
    }, [user?.id, fetchFreinds]);

    //protection 
    if (!user) {
        return <LoadingState fullScreen />;
    }

    return (
        <>  
            {removeFr && 
                <Contain classN="displayBox" width="20%" height="15rem" pad="30px" bgColor="#1d1c1cdc">
                    <h2 className="noMargin ">Confirm</h2>
                    <p style={{fontSize: 20}}>Are you sure you want to remove<br/><span style={{fontSize: 30, fontWeight: 300}}>@{friendUsername}</span><br/> from your friends list ?</p>
                    <Contain classN="userBoxC" width="100%" height="fit-content">
                        <button className="sendBtn" onClick={() => {
                            setRemoveFr(false);
                            setMenu(null);
                            setAdjust(null);
                            removeFriend();
                            }}>Yes
                        </button>
                        <button className="cancelBtn" onClick={() => {
                            setRemoveFr(false);
                            setMenu(null);
                            setAdjust(null);
                            }}>Cancel
                        </button>
                    </Contain>
                </Contain>
            }

            <div className="friends" style={adapt ? { width:"100%", height: "100%", borderRadius: "0px", border: "none" } : null} >
                {!adapt && 
                    <div className="back">
                        <CardContain classN="border" dataType="image" bgColor="black" dimensions="2.5rem" padding="5px" shape="circle" type="button" task={close}>
                            <XI />
                        </CardContain>
                    </div>
                }            

                <h2 className="friendsTitle" style={adapt ? { marginTop: "2rem" } : null}>✨Friends List✨</h2>
                
                <div className="listBox">
                    {Array.isArray(friends) && friends.length === 0 ? (
                        console.log("No friends"),
                        <div className="none"><p className="noneP">No Friends Yet🙂‍↔️</p></div>
                    ) : (
                        console.log("Showcasing friends✨"),
                        friends.map((friend) => (
                            <div key={friend.id} className={`outerFriendBox ${adjust === friend.id ? "layoutAdjust" : ""}`}>
                                <Contain   
                                    width={`${adapt ? "100%" : "70%"}`} 
                                    height="fit-content" 
                                    type={!eclipseHovering ? "button" : null}  
                                    bgColor="#000000bb"
                                    classN={`friendBox ${!eclipseHovering ? "glow" : ""} ${adjust === friend.id ? "marginAdjust2" : ""} `}
                                    task={() => console.log("Clicked friend")}
                                >
                                    <div className="outerContain">
                                        <div className="fix" style={adapt ? { gap: ".5rem"}: null}>
                                            <CardContain align="left" bgColor="transparent" dimensions="fit-content"  padding="10px" shape="rectangular"  size={`${adapt ? "1.5rem" : "xx-large"}`} content={`${friends.indexOf(friend) + 1}.`}/>
                                            <CardContain shape="circle" dimensions={`${adapt ? "3.5rem" : "5rem"}`} dataType="image" upData={friend.pfp ? true : false} content={friend.pfp || DEFAULT_PFP_URL} />
                                            <CardContain align="left" bgColor="transparent" dimensions="fit-content" shape="rectangular" size={`${adapt ? "1.2rem" : "xx-large"}`} padding="10px"  content={`@${friend.username}`}/>
                                        </div>
                                        <div className="eclipse" onMouseEnter={() => setEclipseHovering(true)} onMouseLeave={() => setEclipseHovering(false)}>
                                            <CardContain dataType="image" dimensions="fit-content" padding="5px" shape="circle" type="button" task={() => { menu === friend.id ? (setMenu(null), setAdjust(null)) : (setMenu(friend.id), setAdjust(friend.id))}} >
                                                <Elipse />
                                            </CardContain>
                                        </div>
                                    </div>
                                </Contain>
                                {menu === friend.id && (
                                    <div className="eclipseMenuBox">
                                        <div className="exlipseMItems">
                                            <div className="eclipseI"><DotI /><CardContain bgColor="#161515dc" size="medium" width="fit-content" height="fit-content" padding="3px 8px" radius="5px" shape="rectangular" type="button" task={() => {setRemoveFr(true), setFriendUsername(friend.username), setCurrent({uUsername: friend.username})}} content="Remove Friend ❌" /></div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </div>
        </>
    )
}
