import { useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import "../App.css"
import axios from "../axios.jsx";
import CardContain from "../MainComponents/CardContain.jsx";
import Contain from "../MainComponents/Contain.jsx";
import image1 from "../assets/starr.png"
import { PersonalS } from "../assets/svg";
import { MessageS } from "../assets/svg";
import { OverviewS } from "../assets/svg";
import { ProfileIconS } from "../assets/svg";
import LoadingState from "../components/LoadingState.jsx";

export default function ViewProfile() {
    const { state } = useLocation();
    const [profile, setProfile] = useState(null);

    //useEfect runs immediately to fetch the user information from the backend to display on the profile
    useEffect(() => {
        if (!state?.username) return;
        console.log(state.username);

        //fetching function
        const fetchUser = async () => {
            console.log("fetching user!")
            try {
                const result = await axios.post("/rora/main/pullUser", { username: state.username });
                setProfile(result.data.fUser); 
            } catch (err) {
                console.error("Failed to fetch profile:", err);
            }
        };

        fetchUser();
    }, [state]);

    if (!profile) return <LoadingState fullScreen />;

    return (
        <>
            //The profile code, just a bunch of components that make it work!
            <Contain classN="containR" bgColor="#1b1b1b" >
                <div className="bannerWrapper">
                    <CardContain dataType="image" width="100%" height="100%" shape="rectangular" content={profile.banner || "https://i.pinimg.com/1200x/96/8c/29/968c298c224f2634b0dde977d64fc6fb.jpg"}/>
                    <Contain classN="containB" width="fit-content" height="fit-content">
                        <CardContain  dataType="image" width="175px" height="175px" shape="circle" content={profile.pfp || "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg"}/>
                    </Contain>
                </div>

                <Contain classN="containP" bgColor="transparent" height="50%">
                    <div className="usernameBox">
                        <CardContain align="left" bgColor="transparent"width="fit-content" height="50px" shape="rectangular" radius="20px" size="xxx-large" padding="25px 5px" margin="0 0 3px 0" content={`@${profile.username}`}/>
                    </div>
                    <CardContain bgColor="black" width="500px" height="fit-content" shape="rectangular" radius="20px" padding="20px 20px" align="start" content={profile.bio || "add bio here"}/>
                    <CardContain bgColor="black"width="400px" height="70px" shape="rectangular" radius="20px" type="button" route="/friendsList" content="✨Friends List✨"/>
                </Contain>

                <Contain classN="containC" bgColor="transparent" >
                    <CardContain bgColor="black" width="600px" height="150px" shape="rectangular" radius="20px" content="Posts" size="xx-large"/>
                    <CardContain bgColor="black" width="600px" height="150px" shape="rectangular" radius="20px" content="Videos" size="xx-large"/>
                </Contain>

                //Navigation jsx code
                <Contain classN="containN" bgColor="transparent" >
                    <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                    <CardContain dataType="image" bgColor="black" width="60px" height="60px" shape="circle" type="button" route="/feed">
                        <PersonalS />
                    </CardContain>
                    <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="large" content="Personal Feed"/>
                    </Contain>
                    <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                    <CardContain dataType="image" bgColor="black" width="60px" height="60px" shape="circle" type="button" route="/messages">
                        <MessageS />
                    </CardContain>
                    <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="large" content="Messages"/>
                    </Contain>
                    <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                        <CardContain dataType="image" bgColor="black" width="80px" height="80px" shape="circle" content={image1} type="button" route="/verses"/>
                        <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="x-large" content="Verses"/>
                    </Contain>
                    <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                    <CardContain dataType="image" bgColor="black" width="60px" height="60px" shape="circle" type="button" route="/overview">
                        <OverviewS />
                    </CardContain>
                    <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="large" content="Overview"/>
                    </Contain>
                    <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
                    <CardContain dataType="image" bgColor="black" width="60px" height="60px" shape="circle" type="button" route="/app">
                        <ProfileIconS />
                    </CardContain>
                    <CardContain bgColor="transparent" width="fit-content" height="fit-content" shape="rectangular" size="large" content="Profile"/>
                    </Contain>
                </Contain>
            </Contain>
        </>
    );
}
