import Contain from "../../MainComponents/Contain.jsx";
import CardContain from "../../MainComponents/CardContain.jsx";
import { MessageS, OverviewS, PersonalS, ProfileIconS } from "../../assets/svg.jsx";
import image1 from "../../assets/starr.png";
import { useMain } from "../useMain.js";
import "../mainShell.css";

const NAV_ITEMS = [
  { key: "feed", label: "Personal", Icon: PersonalS },
  { key: "messages", label: "Messages", Icon: MessageS },
  { key: "verses", label: "Verses", icon: image1 },
  { key: "overview", label: "Overview", Icon: OverviewS },
];

export default function MainNavigationDockAdapter() {
  const { activeSection, setActiveSection, profileOpen, setProfileOpen, clearSearch } = useMain();

  const handleNav = (key) => {
    clearSearch();
    setActiveSection(key);
  };

  return (
    <Contain classN="navigation" width="100%" height="100%">
      <Contain classN="containN" width="fit-content">
        {NAV_ITEMS.map(({ key, Icon, icon }) => (
          <Contain key={key} classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
            <CardContain
              classN={`main-nav-btn${activeSection === key ? " is-active" : ""}`}
              dataType="image"
              bgColor="black"
              dimensions={key === "verses" ? "70px" : "55px"}
              shape="circle"
              type="button"
              task={() => handleNav(key)}
              content={icon || undefined}
            >
              {Icon && <Icon />}
            </CardContain>
          </Contain>
        ))}
        <Contain classN="contain" bgColor="transparent" width="fit-content" height="fit-content">
          <CardContain
            classN={`main-nav-btn${profileOpen ? " is-active" : ""}`}
            dataType="image"
            bgColor="black"
            dimensions="55px"
            shape="circle"
            type="button"
            task={() => setProfileOpen(!profileOpen)}
          >
            <ProfileIconS />
          </CardContain>
        </Contain>
      </Contain>
    </Contain>
  );
}
