import FeedBlock from "../feedBlock.jsx";

/**
 * TechLongformFeedBlock (tech)
 * Wraps FeedBlock for reading-first mode.
 */
export default function TechLongformFeedBlock(props) {
  return (
    <FeedBlock
      {...props}
      mode="longform"
      ui={{ ...(props.ui || {}), title: props.ui?.title || "Reading" }}
      behavior={{ ...(props.behavior || {}), filters: { ...(props.behavior?.filters || {}), format: "longform" } }}
    />
  );
}
