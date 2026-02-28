import { useState } from "react";
import { useAuth } from "../useAuth.js";
import { XI } from "../assets/svg.jsx";
import "../index.css";
import CardContain from "../MainComponents/CardContain.jsx";
import axios from "../axios.jsx";
import toast from "react-hot-toast";

export default function Edit({close}) {
  const [bio, setBio] = useState("");
  const [pfp, setPfp] = useState(null);
  const [banner, setBanner] = useState(null);
  const { user, refreshUser } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();

    const formData = new FormData();
    formData.append("bio", bio);
    if (pfp) formData.append("pfp", pfp);
    if (banner) formData.append("banner", banner);
    formData.append("user", JSON.stringify(user)); 

    try {
      const res = await axios.post("/rora/main/updateProfile", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      const response = res.data;

      console.log(`This is res: ${res}`);
      console.log(`Succesful: ${response.succesful}  message: ${response.message}`);

      if (response.succesful) {
        toast.success(response.message);
        await refreshUser();
      } else {
        console.log("Did NOT fuckin save❌");
        toast.error(response.message);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to update.");
    }
  };

  return (
    <>
      <div className="modalPage">
        <div className="back">
            <CardContain classN="border" dataType="image" bgColor="black" dimensions="2.5rem" padding="5px" shape="circle" type="button" task={close}>
                <XI />
            </CardContain>
        </div>
        <h2 className="noMargin">✨Edit Your Profile✨</h2>
        <form
          onSubmit={handleSubmit}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "1rem",
            marginTop: "1rem",
          }}
        >
          <label>
            <h3 style={{ fontWeight: "bold" }}> Enter your bio✨</h3>
            <textarea
              placeholder="Your bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </label>

          <label>
            <h3 style={{ fontWeight: "bold" }}>Profile Pic😎</h3>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setPfp(e.target.files[0])}
            />
          </label>

          <label>
            <h3 style={{ fontWeight: "bold" }}>Banner Image😎</h3>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setBanner(e.target.files[0])}
            />
          </label>

          <div className="btnField">
            <button className="editBtn" type="submit">
              Save
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
