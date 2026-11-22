import { useState } from "react";
import useWorkStats from "../../../main/feed/useWorkStats.js";
import { workRecipeStats } from "../../../main/feed/recipeStats.js";
import { applyPostStatsPatch } from "../../../main/feed/postStatsLink.js";
import { doubleTapStarAction, workStarKnown } from "./showcaseWorkStar.js";

// Refinement list 03 (owner, I1): a work's star as this device knows it, and its double tap. `enabled` is false on a
// public wall (nobody is signed in to star with). Nothing is read: the work carries its engagement (S1.1), and a star
// given anywhere else (the Joined feed, the work view, live stats) reaches it through postStatsLink and the runtime.
export default function useShowcaseWorkStar(work, { enabled = true } = {}) {
  const counts = useWorkStats({ workId: work?.id, enabled: enabled && Boolean(work?.id), read: false });
  const [burst, setBurst] = useState(0);
  const measured = workRecipeStats("showcase_wall", work, null);
  const stats = applyPostStatsPatch(counts.star ? { ...measured, reacted: counts.star.reacted, reactionCount: counts.star.count } : measured,
    counts.linked);
  const known = workStarKnown(work) || Boolean(counts.star) || typeof counts.linked?.reacted === "boolean";
  const canStar = Boolean(counts.enabled && counts.ready && stats.reactionEndpoint);
  const doubleTap = () => {
    const action = doubleTapStarAction({ canStar, known, reacted: stats.reacted, pending: counts.pending });
    if (action === "none") return;
    setBurst((value) => value + 1);
    if (action === "star") void counts.toggleStar(stats);
  };
  return { stats, burst, active: canStar && known, doubleTap };
}
