import Button from "../pages/Components/button";
import { useAuth } from "../useAuth.js";
import '../App.css'
import useWelcomeBack from "../pages/Components/welcome";
import CardContain from "../MainComponents/CardContain";
import Contain from "../MainComponents/Contain";
import { PencilIcon, ImageI, TagI, VideoI, PostI, TweetI, TweetsI } from "../assets/svg";
import { useState, useEffect } from "react";

function Profile({openEdit, postMedia, fullProfile, openFriendsList, clMedia, adapt}) {
  const { user } = useAuth();
  const [imageT, setImageT] = useState(true);
  const [videoT, setVideoT] = useState(false);
  const [tagT, setTagT] = useState(false);
  const [tweetT, setTweetT] = useState(false);
  const [media, setMedia] = useState("Posts");

  const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL || "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";
  const DEFAULT_BANNER_URL = import.meta.env.VITE_DEFAULT_BANNER_URL || "https://i.pinimg.com/1200x/96/8c/29/968c298c224f2634b0dde977d64fc6fb.jpg";

  useEffect(() => {
    if (!clMedia) return; 

    console.log("clMedia is: ", clMedia);
    
    setMedia(clMedia);
  }, [clMedia])

  useWelcomeBack(user);

  const clear = () => {
    setImageT(false);
    setVideoT(false);
    setTagT(false);
    console.log("cleared");
  }

  return(
      <Contain classN="scrollPage"  height="100%" width="100%" >
        <Contain classN={` containR ${adapt ? "alter" : ""}`} bgColor="#1b1b1b" width="100%" height="100%">
          <div className="bannerWrapper">
            <CardContain dataType="image" width="100%" height="100%" shape="rectangular" upData={user && user.pfp ? true : false} content={user.banner || DEFAULT_BANNER_URL}/>
            <Contain classN="containB" width="fit-content" height="fit-content">
              <CardContain  dataType="image" dimensions="110px" shape="circle" upData={user && user.pfp ? true : false} content={user.pfp || DEFAULT_PFP_URL}/>
            </Contain>
          </div>

          <Contain classN="containP" bgColor="transparent" >
              <div className="usernameBox">
                  <CardContain align="left" bgColor="transparent"width="fit-content" height="50px" shape="rectangular" size="1.7rem" padding="25px 5px" margin="0 0 3px 0" content={`@${user.username}`}/>
                  <CardContain dataType="image" bgColor="#000000ff" dimensions="25px" margin="7px 0 0 0" shape="circle" type="button" task={openEdit}>
                    <PencilIcon />
                  </CardContain>
              </div>
              <CardContain bgColor="black" width="80%" height="fit-content" shape="rectangular" radius="15px" padding="10px 20px" size="large" align="left" content={user.bio || "add bio here"}/>
              <CardContain bgColor="black"width="fit-content" height="fit-content" padding="10px 20px" shape="rectangular" radius="12px" type="button" task={openFriendsList} size="large" content="✨Friends List✨"/>
          </Contain>

          <Contain classN="switcher" bgColor="transparent" width="90%" height="fit-content" >
            <CardContain bgColor="black" dimensions="fit-content" shape="rectangular" padding="5px 15px" radius="15px" shadow={`${(imageT && !tweetT && !videoT && !tagT ) ? "0 0 3px 2px white" : "" }`} type="button" task={() => {clear(), setImageT(true), setMedia("Posts")}}><ImageI /></CardContain>
            <CardContain bgColor="black" dimensions="fit-content" shape="rectangular" padding="5px 15px" radius="15px" shadow={`${(videoT && !tweetT && !imageT && !tagT ) ? "0 0 3px 2px white" : "" }`} type="button" task={() => {clear(), setVideoT(true), setMedia("Videos")}}><VideoI /></CardContain>
            <CardContain bgColor="black" dimensions="fit-content" shape="rectangular" padding="5px 15px" radius="15px" shadow={`${(tweetT && !tagT && !videoT && !imageT ) ? "0 0 3px 2px white" : "" }`} type="button" task={() => {clear(), setTweetT(true), setMedia("Tweets")}}><TweetsI /></CardContain>
            <CardContain bgColor="black" dimensions="fit-content" shape="rectangular" padding="5px 15px" radius="15px" shadow={`${(tagT && !tweetT && !videoT && !imageT ) ? "0 0 3px 2px white" : "" }`} type="button" task={() => {clear(), setTagT(true), setMedia("Tagged")}}><TagI /></CardContain>
          </Contain>

          <Contain classN="containC" width="85%" height="15rem" bgColor="transparent" >
            <CardContain bgColor="black" dimensions="90%" shape="rectangular" radius="20px" size="xx-large" type="button" task={() => fullProfile(media)} content={media} />
          </Contain>

          <Contain classN="post" width="48%" height="fit-content" bgColor="#181616ff">
            <CardContain bgColor="black" dimensions="3rem" shape="circle" type="button" task={() => postMedia("post")}><PostI /></CardContain>
            <CardContain bgColor="black" dimensions="3rem" shape="circle" padding="0px 0px 0px 1px" type="button" task={() => postMedia("tweet")}><TweetI /></CardContain>
          </Contain>

          <Button route="/rora/main/test">Alert</Button>
        </Contain>
      </Contain>
  );
}

export default Profile;
