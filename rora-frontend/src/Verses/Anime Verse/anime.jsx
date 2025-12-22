import { useLocation } from "react-router-dom";
import Button from "../../pages/Components/button";

export default function Anime() {
  const { state } = useLocation();
  const { versePayload, userSubAccount } = state || {};

  console.log(`User subAccount info is: ${userSubAccount}`);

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
