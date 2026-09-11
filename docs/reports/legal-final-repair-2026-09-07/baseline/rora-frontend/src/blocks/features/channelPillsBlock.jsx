import ChannelTopTabsBlock from "./channelTopTabsBlock.jsx";
import "../../verse.css";

export default function ChannelPillsBlock(props) {
  return (
    <div className="v-channel-pills" data-role="channel-pills">
      <ChannelTopTabsBlock {...props} />
    </div>
  );
}
