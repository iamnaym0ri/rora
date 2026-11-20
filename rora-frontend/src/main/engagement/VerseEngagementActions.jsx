import { compactCount } from '../utils/verseCardData.js';
import { Heart, MessageCircle, Send } from 'lucide-react';
import useVerseEngagement from './useVerseEngagement.js';
import { openVerseEngagement } from './verseEngagementEvents.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import { shareAvailable } from '../feed/recipeStats.js';
import './verseEngagement.css';

export default function VerseEngagementActions({ verseId, verse }) {
  const model = useVerseEngagement(verseId), stats = model.item?.stats;
  if (!verseId) return null;
  const count = key => stats ? Number(stats[key] || 0).toLocaleString() : '–';
  // Release 2.2.19k (owner: share "ONLY if its a public verse"; contract section 6): a Verse that isn't public has no
  // Share. The card's own access decides at once; the server's viewer.canShare can only take it away.
  const canShare = shareAvailable(verse) && model.item?.viewer?.canShare !== false;
  return <div className="main-verse-engagement" ref={model.activityRef} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
    {/* Release 2.2.18 (owner item 21): the heart answers at once (verseEngagementStore.like) and is never disabled
        once the Verse's counts are in; the icon itself pops on a like, no heart in the middle of the card. */}
    <button type="button" disabled={!model.item} aria-label={`${stats?.viewerLiked ? 'Unlike' : 'Like'} Verse, ${count('likeCount')} likes`} aria-pressed={stats?.viewerLiked === true}
      onClick={() => void model.like().then(result => { if (result === 'checked') confirmRora('Like status checked'); }).catch(error => failRora(error.message))}>
      <Heart key={model.pop || 0} className={`main-verse-like-heart${model.pop ? ' is-popping' : ''}`} size={18} fill={stats?.viewerLiked ? 'currentColor' : 'none'} /><span>{stats ? compactCount(stats.likeCount) : '–'}</span>
    </button>
    <button type="button" onClick={() => openVerseEngagement(verseId, 'comments', verse)} aria-label={`${count('commentCount')} comments, open Verse comments`}><MessageCircle size={18} /><span>{stats ? compactCount(stats.commentCount) : '–'}</span></button>
    {canShare ? <button type="button" onClick={() => openVerseEngagement(verseId, 'share', verse)} aria-label={`Share Verse, ${count('shareCount')} shares`}><Send size={18} /><span>{stats ? compactCount(stats.shareCount) : '–'}</span></button> : null}
    {model.error ? <button className="main-verse-engagement-retry" aria-label={model.error + ' Retry'} onClick={model.refresh}>Retry</button> : null}
  </div>;
}
