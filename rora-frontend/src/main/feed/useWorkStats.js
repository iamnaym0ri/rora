import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import axios from '../../axios.jsx';
import { AuthContext } from '../../authContext.js';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { failRora } from '../../platform/confirmRora.js';
import { acknowledgedLikeCount } from './postCounts.js';
import { engagementStar } from './recipeStats.js';
import { publishPostStats, useLinkedPostStats } from './postStatsLink.js';
import { recordPostView } from './postViews.js';

const WORK_ID = /^[1-9]\d{0,18}$/;

// Release 2.2.19k (owner, B1/B6/B10, C3/C6): an opened Showcase or Reader work's counts and star inside its Verse.
// A work that carries no engagement yet (an older server) has its packet (GET /rora/main/feed/posts/:id/packet, the read
// a shared post opens with) read once when the work opens; recipeStats.js maps both. The star posts the like endpoint
// the Joined feed's star uses, so a star given in the Verse and one given in the feed are the same star.
// `enabled` is false where nobody is signed in (a public wall): there is nothing to read or star there.
// `read` is false once the work carries its own engagement (contract S1.1): the packet read is then skipped.
// Release 2.2.19n (owner, 20 Nov: N2, N3): `view` ({ count, viewerViewed }) counts the work as seen when it opens (the
// Reader; a Showcase work counts its own view through its runtime), and `linked` is what other surfaces published for
// this work since it opened (postStatsLink): a star in the Joined feed, an outside share, a view, a comment. The work's
// own star is published too, so the feed card shows the same star at once.
export default function useWorkStats({ workId, enabled = true, read = true, view = null }) {
  const auth = useContext(AuthContext);
  const accountId = auth?.user?.id ?? null;
  const id = String(workId ?? '');
  const key = `${accountId}:${id}`;
  const valid = enabled && Boolean(accountId) && WORK_ID.test(id);
  const reading = valid && read;
  const [packetRead, setPacketRead] = useState(null);
  const [settled, setSettled] = useState(null);
  const [star, setStar] = useState(null);
  const [pending, setPending] = useState(false);
  const flight = useRef(false);
  const linked = useLinkedPostStats(accountId == null ? null : String(accountId), id);
  const viewRef = useRef(view);
  viewRef.current = view;
  const wantsView = view !== null;

  useEffect(() => {
    const seen = viewRef.current;
    if (!wantsView || !seen || !accountId || !WORK_ID.test(id)) return;
    // Once per opened work; a later count is the view call's own answer.
    void recordPostView({ accountId: String(accountId), postId: id, viewCount: Number(seen.count) || 0, viewerViewed: seen.viewerViewed });
  }, [accountId, id, wantsView]);

  useEffect(() => {
    if (!reading) return undefined;
    const controller = new AbortController();
    const owns = recoveryOwner(accountId);
    axios.get(`/rora/main/feed/posts/${id}/packet`, { signal: controller.signal, timeout: 15000 }).then(({ data }) => {
      if (controller.signal.aborted || !owns()) return;
      if (data?.access !== 'member' || String(data?.packet?.content?.contentId) !== id) return;
      setPacketRead({ key, packet: data.packet });
    }).catch(() => { /* Quiet: the work's own fields stay shown. */ }).finally(() => {
      if (!controller.signal.aborted && owns()) setSettled(key);
    });
    return () => controller.abort();
  }, [accountId, id, key, reading]);

  // `stats` is what the button shows now (recipeStats.workRecipeStats). The star answers at once and settles on the
  // server's answer; a refused or failed star goes back to what it was.
  const toggleStar = useCallback(async (stats) => {
    const endpoint = stats?.reactionEndpoint;
    if (!valid || !endpoint || flight.current) return;
    flight.current = true;
    setPending(true);
    const owns = recoveryOwner(accountId);
    const before = { key, reacted: stats.reacted === true, count: Math.max(0, Number(stats.reactionCount) || 0) };
    // 2.2.19n (N3): every state the star takes is published, so the Joined feed's card shows the same star at once.
    const shown = (state) => {
      setStar(state);
      publishPostStats(String(accountId), id, { reacted: state.reacted, reactionCount: state.count }, { source: 'work' });
    };
    shown({ key, reacted: !before.reacted, count: Math.max(0, before.count + (before.reacted ? -1 : 1)) });
    void recordPostView({ accountId: String(accountId), postId: id, viewCount: Number(viewRef.current?.count) || 0,
      viewerViewed: viewRef.current?.viewerViewed ?? null });
    try {
      const { data } = await axios.post(endpoint);
      if (!owns()) return;
      if (typeof data?.liked !== 'boolean') throw new Error('Star acknowledgment missing');
      // The answer carries the work's fresh engagement (S1.1); older servers answer with liked and a count.
      const fresh = engagementStar(data);
      const shape = { payload: { actions: [{ key: 'like', endpoint }] } };
      shown(fresh ? { key, ...fresh } : { key, reacted: data.liked, count: acknowledgedLikeCount(data, shape, Math.max(0, before.count + (data.liked === before.reacted ? 0 : data.liked ? 1 : -1))) });
    } catch (error) {
      if (!owns()) return;
      shown(before);
      failRora(error?.response?.data?.code === 'VERSE_MEMBERSHIP_REQUIRED'
        ? 'Join this Verse to star its works.' : 'Could not update the star. Try again.');
    } finally {
      flight.current = false;
      if (owns()) setPending(false);
    }
  }, [accountId, id, key, valid]);

  return {
    packet: packetRead?.key === key ? packetRead.packet : null,
    star: star?.key === key ? star : null,
    // Until the read answers, the star state is unknown and a press could take a star away by mistake.
    ready: !reading || settled === key,
    // Refinement list 03 (I1): whether this work can be starred here at all (signed in, a real work id).
    enabled: valid,
    pending,
    toggleStar,
    linked,
  };
}
