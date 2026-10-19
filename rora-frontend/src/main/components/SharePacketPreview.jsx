import { RENDERER_COMPONENTS, resolveRenderer } from '../contracts/rendererRegistry.js';
import { getPacketFeedPresentation } from '../feed/joinedVerseBundles.js';

// Same Main renderer as Joined feed; preview actions belong to the share sheet.
export default function SharePacketPreview({ packet }) {
  const presentation = getPacketFeedPresentation(packet);
  const Renderer = RENDERER_COMPONENTS[resolveRenderer(presentation.recipeKey || packet?.verse?.verseKey, packet?.packetType, packet?.renderVariant)] || RENDERER_COMPONENTS.GenericPacketCard;
  return <div className="main-share-packet-preview" inert><Renderer packet={packet} meta={{}} showActions={false} /></div>;
}
