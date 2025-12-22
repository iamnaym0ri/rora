import { useEffect } from "react";
import toast from "react-hot-toast";

function getCookie(name) {
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)")); //search
  return match ? match[2] : null;
}

export default function useWelcomeBack(user, delayInSeconds = 10) {
  console.log("trigger");
  useEffect(() => {
    if (!user?.username || user?.source === "register") return;

    const now = Date.now();
    const lastVisit = parseInt(getCookie("lastVisit"));

    // If cookie dont exist, it skips welcome back(cause its a new user)
    if (isNaN(lastVisit)) {
      console.log("First time seeing this user — skipping welcome");
    } else {
      const diffInSeconds = (now - lastVisit) / 1000;

      if (diffInSeconds > delayInSeconds) {
        toast.success(`Welcome back, ${user.username}😊`);
      }
    }

    // refreshes cookie
    document.cookie = `lastVisit=${now}; path=/`;
  }, [user]); 
}
