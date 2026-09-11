import Contain from "../../MainComponents/Contain.jsx";
import CardContain from "../../MainComponents/CardContain.jsx";
import { MessageS, OverviewS, PersonalS, ProfileIconS } from "../../assets/svg.jsx";
import image1 from "../../assets/starr.png";
import "../mainShell.css";

export default function MainNavigationDock({
  content,
  setContent,
  userProfile,
  setUserProfile,
}) {
  const getNavClass = (tab) => `main-nav-btn${content === tab ? " is-active" : ""}`;

  return (
    <Contain classN="navigation" width="100%" height="100%">
      <Contain classN="containN" width="fit-content">
        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
          <CardContain
            classN={getNavClass("Personal")}
            dataType="image"
            bgColor="black"
            dimensions="55px"
            shape="circle"
            type="button"
            task={() => setContent("Personal")}
          >
            <PersonalS />
          </CardContain>
        </Contain>
        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
          <CardContain
            classN={getNavClass("Messages")}
            dataType="image"
            bgColor="black"
            dimensions="55px"
            shape="circle"
            type="button"
            task={() => setContent("Messages")}
          >
            <MessageS />
          </CardContain>
        </Contain>
        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
          <CardContain
            classN={getNavClass("Verses")}
            dataType="image"
            bgColor="black"
            dimensions="70px"
            shape="circle"
            content={image1}
            type="button"
            task={() => setContent("Verses")}
          />
        </Contain>
        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
          <CardContain
            classN={getNavClass("Overview")}
            dataType="image"
            bgColor="black"
            dimensions="55px"
            shape="circle"
            type="button"
            task={() => setContent("Overview")}
          >
            <OverviewS />
          </CardContain>
        </Contain>
        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
          <CardContain
            classN={`main-nav-btn${userProfile ? " is-active" : ""}`}
            dataType="image"
            bgColor="black"
            dimensions="55px"
            shape="circle"
            type="button"
            task={() => setUserProfile(!userProfile)}
          >
            <ProfileIconS />
          </CardContain>
        </Contain>
      </Contain>
    </Contain>
  );
}
