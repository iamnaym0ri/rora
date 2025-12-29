import { useLocation, useParams } from "react-router-dom";
import { useState, useEffect } from "react";
import Button from "./pages/Components/button";
import axios from "./axios";
import blockPayload from "./blocks/blockPayload";

export default function Verse() {
  const { verseName } = useParams();
  const { state } = useLocation();

  const [versePayload, setVerse] = useState(null);
  const [userSubAccount, setSubAcc] = useState(null);

  const verseId = state?.verseId;

  useEffect(() => {
    if (!verseId) return;

    const fetchVerse = async () => {
      try {
        const res = await axios.post(`/verses/enter/${verseId}`, {
          verseName
        });

        setVerse(res.data.verse);
        setSubAcc(res.data.subAcc);
      } catch (err) {
        console.error("Failed to load verse:", err);
      }
    };

    fetchVerse();
  }, [verseId, verseName]);

  if (!versePayload || !userSubAccount) {
    return <div>Entering verse…</div>;
  }

  const { layout, features, slots } = versePayload;

  // Stage buckets
  const stage = {};
  slots.forEach(slot => (stage[slot] = []));

  features.forEach((feature, index) => {
    const Block = blockPayload[feature.type];
    if (!Block) {
      console.warn(`Unknown block type: ${feature.type}`);
      return;
    }

    const slot = feature.slot || "main";
    if (!stage[slot]) return;

    stage[slot].push(
      <Block
        key={`${feature.type}-${index}`}
        verseId={versePayload.id}
        userSubAccount={userSubAccount}
        {...feature.props}
      />
    );
  });

  return (
    <>
      <div
        style={{
          minHeight: "95vh",
          width: "100%",
          display: "flex",
          justifyContent: "center"
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: layout?.maxWidth || "900px",
            display: "grid",
            gridTemplateColumns: Array.isArray(stage.sidebar) && stage.sidebar.length > 0 ? "1fr 3fr" : "1fr",
            gap: "1rem",
            padding: "1rem"
          }}
        >
          {/* HEADER */}
          {stage.header && (
            <div style={{ gridColumn: "1 / -1" }}>
              {stage.header}
            </div>
          )}

          {/* MAIN */}
          <div>
            {stage.main}
          </div>

          {/* SIDEBAR */}
          {stage.sidebar && (
            <aside>
              {stage.sidebar}
            </aside>
          )}
        </div>
      </div>

      <Button type="nav" route="/app">Exit Verse</Button>
    </>
  );
}
