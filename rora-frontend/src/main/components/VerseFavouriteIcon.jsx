import { useLayoutEffect, useRef } from "react";
import { Star } from "lucide-react";
import { prefersReducedMotion } from "../../platform/motionPreference.js";

const PLAIN = { fill: "transparent", color: "#fff", transform: "scale(1)" };
const FILLED = { fill: "#f5c542", color: "#f5c542", transform: "scale(1.08)" };

export default function VerseFavouriteIcon({ active, size = 24 }) {
  const icon = useRef(null);
  const previous = useRef(active);
  useLayoutEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    if (prefersReducedMotion() || !icon.current?.animate) return;
    // Favourites reorder the card list. Start after that DOM move, which can
    // cancel a CSS transition, so filling and emptying keep the same motion.
    const animation = icon.current.animate(active ? [PLAIN, FILLED] : [FILLED, PLAIN], {
      duration: 340,
      easing: "cubic-bezier(.2,.8,.2,1)",
    });
    return () => animation.cancel();
  }, [active]);
  return <Star ref={icon} size={size} />;
}
