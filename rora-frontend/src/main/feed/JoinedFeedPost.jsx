import { RENDERER_COMPONENTS, resolveRenderer } from '../contracts/rendererRegistry.js';
import { getPacketFeedPresentation } from './joinedVerseBundles.js';
import JoinedVerseMediaTile from './JoinedVerseMediaTile.jsx';
import { isTileEligible } from './packetMedia.js';
import { postMediaView } from '../contracts/postAdmission.js';
import { RemovedPost } from './PostMedia.jsx';

const recipeRenderers = new Set(['ReaderWorkCard', 'ShowcaseWorkCard', 'CollectionAtlasEntryCard', 'DiscoveryLoopSignalCard']);

// One renderer selection for the Joined feed and every placement of that post.
export default function JoinedFeedPost({ packet, staticPreview = false, ...props }) {
  if (postMediaView(packet).removed) return <RemovedPost post={packet} />;
  const presentation = getPacketFeedPresentation(packet);
  const id = resolveRenderer(presentation.recipeKey || packet?.verse?.verseKey, packet?.packetType, packet?.renderVariant);
  if (!recipeRenderers.has(id) && isTileEligible(packet)) {
    return <JoinedVerseMediaTile {...props} packet={packet} mainChrome staticPreview={staticPreview}
      onToggleSave={props.onSave} onOpenShare={props.onShare} onOpenComments={props.onComment} onTogglePacketLike={props.onToggleLike} />;
  }
  const Renderer = RENDERER_COMPONENTS[id] || RENDERER_COMPONENTS.GenericPacketCard;
  return <Renderer {...props} packet={packet} staticPreview={staticPreview} />;
}
