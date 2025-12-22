import { useState } from "react";
import { XI } from "../assets/svg";
import CardContain from "../MainComponents/CardContain";

export default function MediaPost({ onPost, close }) {
  const [files, setFiles] = useState([]); // array of files
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (onPost) {
      // Pass array of files or URLs to parent
      onPost({ files, caption, hashtags, type: "post" });
    }
    setFiles([]);
    setCaption("");
    setHashtags("");
  };

  const handleFileChange = (e) => {
    const selected = Array.from(e.target.files);
    setFiles(prev => [...prev, ...selected]);
  };


  return (
    <div className="modalPage" style={{ height: "80%", padding: "2rem", borderRadius: "17px" }}>
      <div className="backDev">
        <CardContain
          classN="border"
          dataType="image"
          bgColor="black"
          dimensions="2.5rem"
          padding="5px"
          shape="circle"
          type="button"
          task={close}
        >
          <XI />
        </CardContain>
      </div>

      <h2 style={{ margin: "0px" }}>Create a Post</h2>

      <form
        onSubmit={handleSubmit}
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          gap: "3rem",
        }}
      >
        <label style={{ fontWeight: "bold", width: "100%" }}>
          Photo / Video
          <input
            type="file"
            accept="image/*,video/*"
            multiple // 👈 allow multiple file selection
            onChange={handleFileChange}
            style={{ marginTop: "0.5rem" }}
          />
        </label>

        {/* Multiple previews */}
        {files.length > 0 && (
          <div
            style={{
              width: "100%",
              marginTop: "0.5rem",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
              gap: "10px",
            }}
          >
            {files.map((file, index) => {
              const previewURL = URL.createObjectURL(file);
              return file.type.startsWith("video") ? (
                <video
                  key={index}
                  src={previewURL}
                  controls
                  style={{
                    width: "100%",
                    borderRadius: "0.75rem",
                    maxHeight: "150px",
                    objectFit: "cover",
                  }}
                />
              ) : (
                <img
                  key={index}
                  src={previewURL}
                  alt="preview"
                  style={{
                    width: "100%",
                    borderRadius: "0.75rem",
                    maxHeight: "150px",
                    objectFit: "cover",
                  }}
                />
              );
            })}
          </div>
        )}

        <label style={{ fontWeight: "bold", width: "100%" }}>
          Caption
          <textarea
            placeholder="Write a caption..."
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            style={{
              width: "100%",
              minHeight: "90px",
              padding: "0.75rem",
              borderRadius: "0.5rem",
              backgroundColor: "#111",
              color: "white",
              border: "1px solid #333",
              marginTop: "0.5rem",
            }}
          />
        </label>

        <label style={{ fontWeight: "bold", width: "100%" }}>
          Hashtags
          <input
            type="text"
            placeholder="#sunset #mylife #roraApp"
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            style={{
              width: "100%",
              padding: "0.75rem",
              borderRadius: "0.5rem",
              backgroundColor: "#111",
              color: "white",
              border: "1px solid #333",
              marginTop: "0.5rem",
            }}
          />
        </label>

        <button type="submit" className="postButton">
          Post
        </button>
      </form>
    </div>
  );
}
