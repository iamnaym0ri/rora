// Release 2.2.19k S3: the account switch's one server switch, read at request time. OFF unless the operator sets
// RORA_ACCOUNT_SWITCH=on exactly; unset, empty or any other value is off. It ships off: turning it on is the owner's
// decision (it stores new device data). Off, the routes answer 404 ACCOUNT_SWITCH_UNAVAILABLE, no device credential
// is read or set, no account is linked, no push secondary binding is made, and no push carries `acct`.
//
// Read by the API (roraArch/services/accountDevices.js re-exports it) AND by the push dispatcher, a separate service
// built from this folder (pushArch). Both must carry the same value: with it on in the API only, linked accounts'
// pushes are not delivered and pushes are unlabelled, which is the safe direction.
export const ACCOUNT_SWITCH_ENV = "RORA_ACCOUNT_SWITCH";

export function accountSwitchEnabled(env = process.env) {
  return env?.[ACCOUNT_SWITCH_ENV] === "on";
}
