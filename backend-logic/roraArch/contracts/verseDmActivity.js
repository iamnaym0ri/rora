import { personaPicture } from "./profileDefaults.js";
// VERSE DM ACTIVITY — one key, one preference rule, for every writer
// ============================================================================
// A Verse DM thread can be written from Verse (verseService.sendDmMessage),
// from Main's Look Into panel, from the verse-reply bridge, and — for a message
// held for media screening — by the release outbox drainer. All of them upsert
// the recipient's `dm_message` activity row. They must agree on:
//   * the rollup key, or one thread grows two activity rows per sender
//     (Verse's key: `<verseType>:dm:<threadId>:<senderSubaccountId>`);
//   * the recipient's `notifications.dms` setting (absent → notify; an
//     unreadable setting → notify, exactly as verseService.shouldNotify).

export function verseDmActivityDedupeKey({ verseType, threadId, senderSubaccountId }) {
  return `${verseType}:dm:${threadId}:${senderSubaccountId}`;
}

/** The activity actor shape Verse writes (verseService.subAccToActor). */
export function verseDmActor(subaccount) {
  const pd = subaccount?.profiledata && typeof subaccount.profiledata === "object" ? subaccount.profiledata : {};
  return {
    subAccId: subaccount?.id ?? null,
    name: pd.displayName || pd.name || subaccount?.username || "Someone",
    username: pd.username || subaccount?.username || null,
    pfp: personaPicture(pd.pfp || pd.avatar || pd.profilePic || null),
  };
}

/**
 * Does this recipient want DM activity? `readSettings` is
 * verseModel.getVerseSettingsForSubAccId. Undefined → true; failure → true.
 */
export async function recipientWantsDmActivity({ recipientSubAccId, verseType, readSettings }) {
  try {
    const settings = await readSettings({ subAccId: Number(recipientSubAccId), verseType });
    const notifications = settings && typeof settings === "object" ? settings.notifications : undefined;
    const value = notifications && typeof notifications === "object" ? notifications.dms : undefined;
    return value === undefined ? true : !!value;
  } catch {
    return true;
  }
}
