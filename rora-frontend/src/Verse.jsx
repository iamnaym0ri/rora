import { useLocation, useParams } from "react-router-dom";
import { useState, useEffect } from "react";
import Button from "../../pages/Components/button";
import axios from "./axios";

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
            verseName: verseName
        });

        setVerse(res.data.verse);
        setSubAcc(res.data.subAcc);
        } catch (err) {
            console.error("Failed to load verse:", err);
        }
    };

    fetchVerse();
  }, [verseId, verseName]);


  console.log(`User subAccount info is: ${userSubAccount}`);
  console.log(`Verse payload is: ${versePayload}`);

  if (!versePayload || !userSubAccount) {
    return <div>Entering verse…</div>;
  }

  return (
    <>
    
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "95vh",
          fontSize: "3rem",
        }}
      >
        {versePayload?.message || "No message found"}
      </div>

      <Button type="nav" route="/app">Exit Verse</Button>
    </>
  );
}
