import { MainSupportProvider, useMainSupport } from "../../support/MainSupportContext.jsx";
import SettingsRow from "./SettingsRow.jsx";
import SettingsSectionCard from "./SettingsSectionCard.jsx";

// Release 2.2.19k (owner, 19 Nov: R1/R3: "the report a bug overlay under settings, i feel as if its a bit outdated").
// Settings opened its own older forms (a free Title, a ten-item category menu with "Integration failure" and "Edge
// case", a typed "Affected area"). Its rows now open the same guided forms as the phone menu and the support rail
// (support/MainSupportContext.jsx): the same requests to POST /rora/main/moderation/bug-report and /feedback, with the
// device context attached as before. Settings shows no support rail of its own.
function SettingsSupportRows({ innerRef }) {
  const { openBugReport, openFeedback } = useMainSupport();
  return (
    <SettingsSectionCard
      id="settings-support"
      sectionKey="support"
      title="Support"
      description="Report a problem or tell us what you think."
      innerRef={innerRef}
    >
      <p className="main-settings-connected-note">
        Reports and feedback go straight to the Rora team.
      </p>

      <SettingsRow
        label="Report a bug"
        description="Something broken, missing or not working right? Tell us where and what happened."
      >
        <button type="button" className="main-settings-connected-btn" onClick={() => openBugReport("main")}>
          Open
        </button>
      </SettingsRow>

      <SettingsRow
        label="Send feedback"
        description="Ideas, likes and dislikes about Rora."
      >
        <button type="button" className="main-settings-connected-btn" onClick={() => openFeedback("main")}>
          Open
        </button>
      </SettingsRow>
    </SettingsSectionCard>
  );
}

export default function SettingsSupportSection({ innerRef }) {
  return (
    <MainSupportProvider activeSection="settings" rail={false}>
      <SettingsSupportRows innerRef={innerRef} />
    </MainSupportProvider>
  );
}
