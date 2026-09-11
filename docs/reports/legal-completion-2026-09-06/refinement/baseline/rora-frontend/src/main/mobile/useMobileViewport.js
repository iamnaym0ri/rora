import { useEffect, useState } from "react";

const MAIN_PHONE_MEDIA_QUERY = "(max-width: 599.98px)";

function readPhoneViewport() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(MAIN_PHONE_MEDIA_QUERY).matches;
}

export default function useMobileViewport() {
  // Read the current viewport for the initial render. Starting at `false` and
  // correcting it in an effect briefly mounted the desktop Verse tree on every
  // phone entry, then destroyed it as the phone shell took over.
  const [isPhone, setIsPhone] = useState(readPhoneViewport);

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
