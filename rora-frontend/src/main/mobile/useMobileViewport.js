import { useEffect, useState } from "react";

const MAIN_PHONE_MEDIA_QUERY = "(max-width: 599.98px)";

export default function useMobileViewport() {
  const [isPhone, setIsPhone] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      setIsPhone(false);
      return undefined;
    }

    const mediaQueryList = window.matchMedia(MAIN_PHONE_MEDIA_QUERY);
    const sync = () => setIsPhone(mediaQueryList.matches);

    sync();

    if (typeof mediaQueryList.addEventListener === "function") {
      mediaQueryList.addEventListener("change", sync);
      return () => mediaQueryList.removeEventListener("change", sync);
    }

    mediaQueryList.addListener(sync);
    return () => mediaQueryList.removeListener(sync);
  }, []);

  return {
    isPhone,
    phoneMediaQuery: MAIN_PHONE_MEDIA_QUERY,
  };
}

export { MAIN_PHONE_MEDIA_QUERY };
