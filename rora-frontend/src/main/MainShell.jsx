import Contain from "../MainComponents/Contain.jsx";
import Profile from "../pages/mProfile.jsx";
import MainProvider from "./MainContext.jsx";
import MainTopBar from "./components/MainTopBar.jsx";
import MainContent from "./MainContent.jsx";
import MainOverlayLayer from "./MainOverlayLayer.jsx";
import MainNavigationDockAdapter from "./components/MainNavigationDockAdapter.jsx";
import { useMain } from "./useMain.js";
import "./mainShell.css";

function MainShellInner() {
  const { profileOpen, openOverlay, friendRequest } = useMain();

  return (
    <>
      <MainOverlayLayer />

      <Contain
        classN={`baseStyle ${friendRequest ? "blurred" : ""}`}
        width="100vw"
        height="100vh"
      >
        <MainTopBar />

        <Contain classN="appContent" width="100%" height="100%">
          <Contain
            classN={`shellPayload ${profileOpen ? "sharedBasis" : "fullBasis"}`}
            width="100%"
            height="100%"
            bgColor="#000000"
          >
            <MainContent />
          </Contain>
          {profileOpen && (
            <Contain classN="userProfile" width="100%" height="100%" bgColor="#000000">
              <Profile
                openEdit={() => openOverlay("edit")}
                openFriendsList={() => openOverlay("friends")}
                postMedia={(type) => openOverlay(type)}
                fullProfile={() => openOverlay("fullProfile")}
              />
            </Contain>
          )}
        </Contain>

        <MainNavigationDockAdapter />
      </Contain>
    </>
  );
}

export default function MainShell() {
  return (
    <MainProvider>
      <MainShellInner />
    </MainProvider>
  );
}
