// 2.2.4 P3 (protectedTokens.test.mjs:134 flake): class check with fresh keys (no secret is printed). Seal N invite
// tokens and count how often each damage still opens: the old "last two chars -> AA" vs the new middle-char flip.
const root = process.argv[2];
const { generateKeyMaterial, resetKeyringCache } = await import(`${root}/shared/protectedData.js`);
Object.assign(process.env, { RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(), RORA_INDEX_KEY_ACTIVE: "k1",
  RORA_INDEX_KEY_K1: generateKeyMaterial(), RORA_VERIFIER_KEY_ACTIVE: "k1", RORA_VERIFIER_KEY_K1: generateKeyMaterial() });
resetKeyringCache();
const invites = await import(`${root}/roraArch/contracts/inviteToken.js`);
const opens = (sealed) => { try { return invites.revealInviteTokenForRecipient({ sealed, verseId: 5, recipientId: 42 }) != null; } catch { return false; } };
const N = Number(process.argv[3] || 4000);
let oldOpened = 0, newOpened = 0, sameOld = 0;
for (let i = 0; i < N; i++) {
  const sealed = invites.sealInviteTokenForRecipient({ token: invites.generateInviteToken(), verseId: 5, recipientId: 42 });
  const oldD = `${sealed.slice(0, -2)}AA`;
  if (oldD === sealed) sameOld++;
  if (opens(oldD)) oldOpened++;
  const at = sealed.lastIndexOf(".") + 1 + Math.floor((sealed.length - sealed.lastIndexOf(".") - 1) / 2);
  const newD = `${sealed.slice(0, at)}${sealed[at] === "A" ? "B" : "A"}${sealed.slice(at + 1)}`;
  if (opens(newD)) newOpened++;
}
console.log(JSON.stringify({ seals: N, oldDamageStillOpened: oldOpened, oldDamageIdenticalString: sameOld, newDamageStillOpened: newOpened }));
