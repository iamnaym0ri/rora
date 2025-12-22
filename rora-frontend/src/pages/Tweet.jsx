import { useState } from "react";
import CardContain from "../MainComponents/CardContain";
import { XI } from "../assets/svg";

export default function Tweet({ onPost, close }) {
  const [text, setText] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (onPost) {
      onPost({ text, type: "tweet" });
      console.log("posted");
    }
    setText("");
  };

  return (
    <div className="modalPage" style={{ height: "70%", padding: "2rem", borderRadius: "17px" }}>
      <div className="backDev">
        <CardContain classN="border" dataType="image" bgColor="black" dimensions="2.5rem" padding="5px"  shape="circle" type="button" task={close}>
            <XI />
        </CardContain>
      </div>

      <h2 style={{ margin: "0px", padding: "10px" }}> ✨ Tweet Something ✨</h2>

      <form
        onSubmit={handleSubmit}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "2.5rem",
        }}
      >
        <textarea
          placeholder="What's happening?"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={280}
          style={{
            width: "100%",
            minHeight: "170px",
            padding: "0.75rem",
            borderRadius: "0.5rem",
            backgroundColor: "#111",
            color: "white",
            border: "1px solid #ffffff5b",
          }}
        />

        <div style={{ textAlign: "right", fontSize: "0.9rem", color: "gray" }}>
          {text.length}/280
        </div>

        

        <button type="submit" className="tweetButton">
          Post Tweet
        </button>
      </form>
    </div>
  );
}
