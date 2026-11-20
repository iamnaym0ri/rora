import { useLayoutEffect, useRef } from "react";
import { Heart } from "lucide-react";
import { prefersReducedMotion } from "../../platform/motionPreference.js";

// Release 2.2.19l (owner, 20 Nov): the Verse overlay's like is a plain icon that moves exactly like the favourite
// star (VerseFavouriteIcon): filling and emptying take the same 340 ms motion. Liked is the Verse cards' heart red.
const PLAIN = { fill: "transparent", color: "#fff", transform: "scale(1)" };
const FILLED = { fill: "#FF2400", color: "#FF2400", transform: "scale(1.08)" };

export default function VerseLikeIcon({ active, size = 24 }) {
  const icon = useRef(null);
  const previous = useRef(active);
  useLayoutEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    if (prefersReducedMotion() || !icon.current?.animate) return;
    const animation = icon.current.animate(active ? [PLAIN, FILLED] : [FILLED, PLAIN], {
      duration: 340,
      easing: "cubic-bezier(.2,.8,.2,1)",
    });
    return () => animation.cancel();
  }, [active]);
  return <Heart ref={icon} size={size} aria-hidden="true" />;
}
