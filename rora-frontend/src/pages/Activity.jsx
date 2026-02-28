import axios from "../axios.jsx"
import Contain from "../MainComponents/Contain.jsx";
import CardContain from "../MainComponents/CardContain.jsx";
import { Back, Elipse, ChevronDownI, DotI } from "../assets/svg.jsx";
import { useState, useEffect, useCallback } from "react"
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../useAuth.js";
import toast from "react-hot-toast";

export default function Activity(){
    const [notification, setNotification] = useState([]);
    const [username, setUsername] = useState("");
    const [userPfp, setUserPfp] = useState("");
    const [accept, setAccept] = useState(false);
    const [menu, setMenu] = useState(null);
    const [adjust, setAdjust] = useState(null); 
    const [eclipseHovering, setEclipseHovering] = useState(false);
    const [removeFr, setRemoveFr] = useState(false);
    const [friendUsername, setFriendUsername] = useState();
    const [current, setCurrent] = useState({});
    const navigate = useNavigate();
    const location = useLocation();
    const { user } = useAuth();

    const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL || "https://i.pinimg.com/736x/83/bc/8b/83bc8b88cf6bc4b4e04d153a418cde62.jpg";

    const fetchNotifications = useCallback(async () => {
        if (!user?.id) return;
        try {
            const result = await axios.get("/rora/main/newNotifications");
            const notifArray = result.data.notification;
            setNotification(notifArray);
        } catch (err) {
            console.error("Notification fetch failed:", err);
        }
    }, [user?.id]);

    //calls fetchNotification
    useEffect(() => {
        if (!user?.id) return;
        fetchNotifications();
    }, [user?.id, location.pathname, fetchNotifications]);   

    useEffect(() => {
        const interval = setInterval(() => {
            setNotification((prev) => [...prev]);
        }, 60000); 

        return () => clearInterval(interval);
    }, []);


    function getRelativeTime(timestamp) {
        const now = new Date();
        const then = new Date(timestamp);
        const diffInSeconds = Math.floor((now - then) / 1000);
        const diffInMinutes = Math.floor(diffInSeconds / 60);
        const diffInHours = Math.floor(diffInSeconds / 3600);
        const diffInDays = Math.floor(diffInSeconds / 86400);
        const diffInWeeks = Math.floor(diffInSeconds / 604800);

        if (diffInSeconds < 60) return "Just now";
        if (diffInSeconds < 3600) return `${diffInMinutes}m`;
        if (diffInSeconds < 86400) return `${diffInHours}h`;

        const isYesterday =
            diffInDays === 1 &&
            now.getDate() !== then.getDate(); 

        if (isYesterday) return "Yesterday";
        if (diffInSeconds < 604800) return `${diffInDays}d`;
        return `${diffInWeeks}w`;
    }

    const add = async (senderID) =>{
        console.log("Adding to friends list");
        const result = await axios.post("/rora/main/friendsList", {friendU: username.slice(1), user: user });
        if(result){
            console.log("Updating Friend Status tag");
            const result2 = await axios.post("/rora/main/updateTag", {id: senderID, state: "accept"});
            if(result2) {
                setAccept(false);
                await fetchNotifications()
                console.log("Friend Request Accepted!");
            }
            toast.success(`${username} has been added to your Friends List✨`);
        }        
    }

    const reject = async (reciverID) => {
        console.log("Updating friend request status!");        
        const result = await axios.post("/rora/main/updateTag", {id: reciverID, state: "reject"});
        if(result){
            await fetchNotifications()
            console.log("Friend Request Rejected!");
        }
    }

   const removeFriend = async () => {
        try {
            console.log("Removing friend");
            console.log(current);

            const result = await axios.post("/rora/main/remove", {
                friendUsername: current.uUsername,
                id: user.id,
            });

            if (result) {
                console.log("Remove frien result was truthy!");
                await fetchNotifications();
                toast.success(`You and @${current.uUsername} are no longer friends.`);
            } else {
                toast.error("Something went wrong while removing friends!");
            }
        } catch (error) {
            console.log("Something went wrong while removing friend❌");
            console.error("Remove friend failure: ", error);

            if (error.response && error.response.status === 500) {
                // Grab backend message if provided
                const backendMessage = error.response.data?.message || "Server error occurred.";
                toast.error(backendMessage);
                console.log(backendMessage);
            } else if (error.response?.data?.message) {
                // Handle other errors with a custom message from backend
                toast.error(error.response.data.message);
            } else {
                toast.error("Unexpected error occurred while removing friend.");
            }
        }
    };

    if (!user) {
        return <p>Loading...</p>;
    }

    return (
        <>  
            {accept && 
                <Contain classN="displayBox" width="27%" height="fit-content" bgColor="#1d1c1cdc">
                    <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="xxx-large" padding="10px" content={username} />
                    <CardContain dataType="image" bgColor="black" width="200px" height="200px" shape="circle" upData={userPfp ? true : false} content={userPfp || DEFAULT_PFP_URL} />
                    <p style={{fontSize: 20}}>Sent You A Friend Request.</p>
                    <p style={{fontSize: 20}}>Do You want to add them you the <br/> ✨Friends List✨?</p>
                    <Contain classN="userBoxC" width="100%" height="fit-content">
                        <button className="sendBtn" onClick={() => {
                            add(notification.find(n => n.message.includes(username))?.sender_id);
                            console.log(username);
                            }}>Yes✨
                        </button>
                        <button className="cancelBtn" onClick={() => {
                            setAccept(false);
                            reject(notification.find(n => n.message.includes(username))?.user_id);
                            }}>Reject❌
                        </button>
                    </Contain>
                </Contain>
            }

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

            <div className={`subPages activity ${accept ? "blurred" : ""}`}>
                <div className="back">
                    <CardContain dataType="image" bgColor="black" width="fit-content" height="fit-content" shape="circle" type="button" route="/app">
                        <Back />
                    </CardContain>
                </div>
                <h1 className="activityTitle">Activity✨</h1>
                <div className="listBox">
                    {Array.isArray(notification) && notification.length === 0 ? (
                        <div className="none"><p className="noneP">No activity yet.</p></div>
                    ) : (
                    notification.map((n) => (
                        <div key={n.id} className="outerNotificationBox">
                            <Contain 
                                classN={`notificationBox ${n.friend_status === "accepted" && !eclipseHovering ? "glow" : ""} ${adjust === n.id ? "marginAdjust" : ""}`} width="45%" height="fit-content" 
                                type={n.friend_status === "accepted" && !eclipseHovering ? "button" : null} 
                                task={() => navigate("/viewProfile", { state: { username: n.message.split(" ")[0].slice(1) } })} 
                                bgColor="#000000dc"
                            >
                                <>
                                    <CardContain dataType="image" dimensions="80px" shape="circle" upData={n.pfp ? true : false} content={n.pfp || DEFAULT_PFP_URL} />
                                    <p className="notificationMsg">{n.message}</p>
                                    <span className="notif-time">
                                        {getRelativeTime(n.created_at)}
                                    </span>
                                    {n.type === "friend_request" && !n.friend_status ? (
                                            <button className="reviewBtn" onClick={() => {
                                                const extracted = n.message.split(" ")[0]; 
                                                setUsername(extracted); 
                                                setUserPfp(n.pfp); 
                                                setAccept(true);
                                            }}>Review</button>
                                        ) : n.type === "friend_request" && n.friend_status === "rejected" ? (
                                            <div className="requestStatus">Rejected❌</div>
                                        ) : n.type === "friend_request" && n.friend_status === "accepted" ? (
                                            <div className="requestStatus">Accepted✨</div>
                                        ) : null
                                    }
                                </>
                                <div className="eclipse" onMouseEnter={() => setEclipseHovering(true)} onMouseLeave={() => setEclipseHovering(false)}>
                                    <CardContain dataType="image" dimensions="fit-content" padding="10px" shape="circle" type="button" task={() => { menu === n.id ? (setMenu(null), setAdjust(null)) : (setMenu(n.id), setAdjust(n.id))}} >
                                        <Elipse />
                                    </CardContain>
                                </div>
                            </Contain>
                            {menu === n.id && (
                                <div className="eclipseMenuBox">
                                    <div className="eMarker"><ChevronDownI /></div>
                                    <div className="exlipseMItems">
                                        <div className="eclipseI"><DotI /><CardContain bgColor="#161515dc" size="medium" width="fit-content" height="fit-content" padding="3px 8px" radius="5px" shape="rectangular" type="button" task={() => {setRemoveFr(true), setFriendUsername(n.message.split(" ")[0].slice(1)), setCurrent({uUsername: n.message.split(" ")[0].slice(1)})}} content="Remove Friend ❌" /></div>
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
