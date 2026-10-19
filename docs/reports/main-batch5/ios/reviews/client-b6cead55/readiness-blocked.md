# MAIN-B5 client review — blocked on iPhone connectivity

Task `imac-review-client`, execution `imac-mve34m3v-l6ucp`, 2026-10-18 UTC. Exact client **`b6cead55ae90db6b59eefaf05d1de4214f18f26b`**, with native input **`ec19d603937fae926b34d98ffd03e721540610bd`**. Both commits were fetched from origin. The managed branch started clean at `f76223f92`.

**No client-review verdict is issued.** The required fresh device-preservation check cannot run. No build, installation, native input, real social action or production operation was attempted. No check_go build/install call was needed because neither step was reached.

## Fresh observations

- `iphone lock-status`: no device-lock holder.
- `iphone status`: `ok:false`, WDA unavailable, no runner process. Existing USB-forward processes were left untouched.
- `xcrun devicectl list devices --timeout 10`: the expected iPhone 11 appears as **connecting**.
- `xcrun devicectl device info lockState --device 2DC98319-C439-5E32-8993-AB992FE43FB9`: failed with CoreDeviceError 4000, connection invalidated, network error 60 / operation timed out.
- `pymobiledevice3 usbmux list`: **`[]`**, no device visible over USB.

The phone's installed build, account, session, drafts, pending work, lock state and current owner use are therefore **unverified now**. No assumption was made from the historical receipt. There is no evidence of a different Verse-lane build; the installed build simply could not be read. WDA was not started against an absent USB device. No shared daemon or other checkout was touched.

[Readiness evidence](readiness.json) includes the results and exact input artifact hashes. The client candidate report, Android build receipt and ledger all match the three hashes supplied in the dispatch. Reading the candidate report is not a completed source review. The client implementation and physical findings remain to be reviewed together after connectivity returns.

## Resume requirements

Owner: reconnect the test iPhone to this iMac by USB, unlock it, complete any trust prompt on the phone, and leave Rora on Main Feed, idle. Then run:

```sh
relay admin retry imac imac-mve34m3v-l6ucp
```

This requests device availability only. The standing development-install authorization remains sufficient; no renewed install grant and no `iphone-observation` request are needed. The batch preservation rules require the fresh account/draft/pending-work read before installation; that is why work stopped here. The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) was read for the native workflow; no OS prompt was visible or handled in this attempt.

On retry, inspect everything afresh and use check_go before build/install. The last **historical** receipt is dev assembly `a027d491`, archive `d3d4214ffa0a479325d68f6ce8c329bc5ccaf7d5a404416887ef546c976654f3`, container `47C36653-20CF-4CB4-AAA7-49024975B618`, account 28, 32 drafts plus 3 failed actions. That is a comparison point only, not this attempt's preservation proof.

Remaining authorized review: exact client plus native source in an isolated development assembly; preserve every current recovery item; physical image/video zoom and ordinary video controls; five-item picker/previews/reorder and isolated grouped grid without sending; in-app exact post/profile landing; Profile keyboard/outer-scroll hold. External cold/warm taps remain with the owner after W1. No client issue is declared fixed or rejected by this connectivity checkpoint.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. No Verse-lane branch/worktree used; actual installed build could not be inspected.
