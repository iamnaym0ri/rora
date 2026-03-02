import Container from "./Components/shell";
import Form from "./Components/form";
import Button from "./Components/button";
import Alert from "./Components/alert";
import CardContain from "../MainComponents/CardContain";
import image1 from "../assets/1.png";
import { useLocation } from "react-router-dom";
import { useState, useEffect } from "react";

export default function Home(){
  const location = useLocation();
  const query = new URLSearchParams(location.search);
  const expired = query.get("session");

  const [showBanner, setShowBanner] = useState(false);

  //useEffect runs to check if session is still active.
  useEffect(() => {
    if (expired === "expired") {
      setShowBanner(true);
    }
  }, [expired]);
 
  return (
    <div className="home-auth-shell">
      {showBanner && (
        <Alert
          message="Your session expired due to inactivity. Please log in again."
          type="warning"
          dismissible={true}
          onClose={() => { setShowBanner(false); }}
        />
      )}
      <div className="home-auth-card">
        <CardContain
          dataType="image"
          width="min(400px, 100%)"
          height="100px"
          bgColor="black"
          shape="rectangular"
          radius="20px"
          content={image1}
        />
        <div className="home-auth-content">
          <Container paragraph="⭐Welcome To Rora! The Multiversal Platform!⭐">
            <Form route="/rora/main/login" />
            <h3>OR</h3>
            <h2>Create a new account</h2>
            <Button route="/register" type="nav" title="Register">Register✨</Button>
          </Container>
        </div>
      </div>
    </div>
  );
}
