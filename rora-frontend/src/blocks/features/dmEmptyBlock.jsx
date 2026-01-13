import "../../verse.css";

export default function DmEmptyBlock({ ui }) {
  return (
    <div className="v-dmEmpty">
      <div className="v-dmEmpty-title">{ui?.title || "No chat selected"}</div>
      <div className="v-dmEmpty-sub">{ui?.subtitle || "Pick a conversation on the left."}</div>
    </div>
  );
}
