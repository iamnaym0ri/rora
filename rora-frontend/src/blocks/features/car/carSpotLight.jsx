import { useMemo } from "react";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

export default function CarSpotlightBlock({ data }) {
  const { emitIntent } = useVerse();

  const spotlight = useMemo(() => {
    const seed = {
      title: "Build of the Week",
      subtitle: "Clean. Loud. Precise.",
      image: "https://images.unsplash.com/photo-1503736334956-4c8f8e92946d",
      laneId: "supercar"
    };
    return { ...seed, ...(data || {}) };
  }, [data]);

  return (
    <div className="car-spotlight">
      <div className="car-spotlight-media">
        <img src={spotlight.image} alt={spotlight.title} />
      </div>

      <div className="car-spotlight-body">
        <div className="car-spotlight-text">
          <h3>{spotlight.title}</h3>
          <p>{spotlight.subtitle}</p>
        </div>

        <button
          className="car-spotlight-cta"
          onClick={() =>
            emitIntent({
              type: "OPEN_FEED_ITEM",
              from: "CarSpotlightBlock",
              payload: { itemType: "carLane", itemId: spotlight.laneId }
            })
          }
        >
          Explore lane →
        </button>
      </div>
    </div>
  );
}
