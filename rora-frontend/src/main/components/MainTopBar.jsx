import Contain from "../../MainComponents/Contain.jsx";
import CardContain from "../../MainComponents/CardContain.jsx";
import SearchBar from "../../pages/Components/search.jsx";
import { SparkleIcon, Settings } from "../../assets/svg.jsx";
import { useMain } from "../useMain.js";
import { getMainSearchConfig } from "../mainConfig.js";
import { handleSearch } from "../actions/searchActions.js";

const SECTION_LABELS = {
  feed: "Personal",
  messages: "Messages",
  verses: "Verses",
  overview: "Overview",
};

export default function MainTopBar() {
  const { user, activeSection, profileOpen, setSearchResult } = useMain();

  const sectionLabel = SECTION_LABELS[activeSection] || "Personal";
  const { placeholder, searchType } = getMainSearchConfig(sectionLabel, profileOpen);

  return (
    <Contain classN="navBar" width="100%" height="100%" bgColor="#000000f5" pad="15px">
      <div className="navBarItemOne">
        <CardContain
          bgColor="transparent"
          width="15rem"
          height="fit-content"
          padding="10px"
          shape="rectangular"
          size="xx-large"
          content={`Rora.${sectionLabel}`}
        />
        <CardContain
          dataType="image"
          bgColor="black"
          dimensions="40px"
          padding="2px"
          border="1px solid rgba(255, 255, 255, 0.7)"
          shape="circle"
          type="button"
          route="/activity"
        >
          <SparkleIcon />
        </CardContain>
        <div className="navResults">
          <SearchBar
            onSearch={(result) => handleSearch(result, setSearchResult)}
            placeholder={placeholder}
            searchType={searchType}
            content={sectionLabel}
            userO={user}
          />
        </div>
      </div>
      <Contain classN="contain" width="fit-content" height="fit-content">
        <CardContain
          dataType="image"
          bgColor="#000000ff"
          border="1px solid rgb(255, 255, 255, 0.7)"
          dimensions="45px"
          margin="10px 0 0 0"
          shape="circle"
          type="button"
          route="/settings"
        >
          <Settings />
        </CardContain>
        <CardContain
          bgColor="transparent"
          width="fit-content"
          height="fit-content"
          shape="rectangular"
          size=".9rem"
          padding="5px"
          content="Settings"
        />
      </Contain>
    </Contain>
  );
}
