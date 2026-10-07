# Phase 8B: Take photo when Android ends Rora while the camera is open (A16, C5), 6 Oct 2026

Branch `helper/camera-restore` (from the C6 preparation `5bb6a4eb`), worktree `C:\rw\camrestore`. All work was local: no phone, no adb, no DevTools to the phone, no live API. Nothing was pushed or merged.

| Item | Status |
|---|---|
| Take photo in a DM loses both the photo and the user's place when Android ends the process while the camera is open | **Fixed** in `32d4954a`. Still needs device confirmation (test below). |
| Native (Android) code | **Unchanged.** It was not needed (see "Native"). |
| Look Into composers (cross-Verse threads in Messages) | **Deferred.** They name no return place, so a killed capture there still loses its photo, as before. Only Main DMs (one-to-one and group) are covered. |
| A capture killed and never returned (task swiped away) leaves its record for up to 10 min | **Accepted edge.** During that time the startup cleanup is skipped. The stray JPEG is removed by the next capture, or by the first launch after the record expires. |

## What `appRestoredResult` is (Capacitor 8.5.2, App 8.1.1, Camera 8.0.2)

- **Saving the call.** When Rora's activity stops, `Bridge.saveInstanceState` (`Bridge.java:1092`) saves the camera call: plugin `Camera`, method `getPhoto`, its options, and the plugin's own bundle. That bundle includes `cameraImageFileSavePath` (`CameraPlugin.java:883`).
- **Restoring the call.** After a process death, `restoreInstanceState` (`Bridge.java:1058`) rebuilds the call with callback id `-1` (`:1072`) and restores the camera's file path (`:1085` → `CameraPlugin.java:892`).
- **Handling the result.** At `onStart`, the activity result reaches `processCameraImage` (`CameraPlugin.java:404`) through `Plugin.java:147-150`. For `resultType: Uri` it resolves with `returnFileURI` (`:688`):
  - `format: "jpeg"`, `exif`, `saved: false`;
  - `path` = `file:///storage/emulated/0/Android/data/com.rorasocial.app/files/Pictures/JPEG_<yyyyMMdd_HHmmss>_<n>.jpg` (`CameraUtils.java:23-24`);
  - `webPath` = `https://localhost/_capacitor_file_/storage/…` (`:695-696`).

  These are the same fields a normal `getPhoto` returns.
- **Event shape.** The call is dangling (id `-1`), so `MessageHandler.java:121-131` passes it to `App.fireRestoredResult`. The App plugin then emits `appRestoredResult` with `PluginResult.getWrappedResult()` (`PluginResult.java:75`), shaped `{ pluginId, methodName, success, data | error }`. Null fields are dropped, so a success has no `error` and a failure (`{ message: "User cancelled photos app" }`) has no `data`. The JS listener receives this object (`native-bridge.js:956`).
- **Retention.** `notifyListeners(…, retainUntilConsumed = true)` (`AppPlugin.java:44`). With no listener, the event is kept natively (`Plugin.java:665-678`). When the first listener is added to an empty list, the kept events go to that listener and are deleted (`:631-640`, `:716-723`). Later listeners never see them.
- **What the A16 log shows.** The result fired at 12:26:55.863 ("No listeners found"). The app's first listener was added at 57.024 and got it at 57.027. The removal at 57.862 and the re-add at 58.502 are the bridge remounting while legal status loads (`Auth.jsx:423`, `:461`).

## Cause

The result reached the app, but the app threw it away:

1. **The listener deleted the photo.** The only `appRestoredResult` listener was NativePlatformBridge's, added on each mount (`NativePlatformBridge.jsx:254` at `5bb6a4eb`). It ran `cleanupNativeCaptures()`, and `RoraDevicePlugin.cleanupCaptures` (`RoraDevicePlugin.java:56`) deletes every `JPEG_[0-9_]+\.jpg` in the camera's folders (`:275`). The restored photo is one of those files.
2. **The startup cleanup deleted it too.** The bridge's mount also ran the same cleanup (`:98` at `5bb6a4eb`), with no check for a photo coming back.
3. **Nothing remembered the place.** The new WebView loads `/` → `/app` (`main.jsx:61`) and lands on the user's own profile.

Confidence: high. This follows from the code above and matches every line of the A16 log.

## Design (`32d4954a`)

**The record** (`rora-frontend/src/platform/captureRestore.js:36-69`). It is stored in localStorage under `rora.capture.pending.v1` (sessionStorage does not survive a new WebView) as `{ v, account, scope, path, state, at }`:
- `scope`: the composer it is for (the DM's draft scope, `message:main:<id>`);
- `path`: `/main/messages?threadId=<id>`, the same destination a DM notification tap uses;
- `state`: `{ messageThreadReturn }`, the snapshot Messages already restores after a profile round trip. On a phone it reopens the thread view, not the list, at the message being read.

It never holds file paths, file bytes or message text. It expires after 10 minutes (expired and unreadable records are removed on reading). If a write fails, any older record is removed, so an old record can never claim a new photo.

**Writing and clearing it** (`devicePicker.js:35-36`, `:43`). `capturePhoto` clears any older record and writes this capture's immediately before `Camera.getPhoto`, using the boundary's signed-in account. Its `finally` clears it on every return the page sees: selected, cancelled or failed.

**The decision** (`captureRestore.js:79`):
- `other`: not `Camera.getPhoto`;
- `cancelled`: `success !== true`;
- `discard`: no fresh record, a record for another account, or nobody signed in;
- `restore`: otherwise.

**The controller** (`captureRestore.js:96-183`):
- `receive` holds the camera result.
- `settle` decides once the session has an answer. A `restore` opens the conversation, reads the photo, deletes the camera's files, and keeps the photo in memory for the composer with that scope.
- `take` hands it over once, after the current commit's effects. This matters because an opening conversation clears its composer on mount (`MessagesSection.jsx:1447-1461`), and a photo handed over inside that mount would be cleared.
- Leaving the account (logout, a lost session, another account) drops anything waiting (`:147`). A launch's own `session_start` keeps it.
- `restoring()` is true while a photo may still come back.

**The bridge** (`NativePlatformBridge.jsx`):
- The listener is added at module level (`:78-82`), so it runs before anything renders. In the built app bundle it sits in the entry chunk ahead of `createRoot(...).render`, and it is the only one.
- When a photo may be restored, it extends the existing launch cover. That is the same "Opening" cover notification taps use, bounded at 6 s, so the profile is not shown first.
- The startup cleanup only runs when `!captureRestore.restoring()` (`:114`).
- `restoreCapture` (`:273-286`) opens the record's path after the same route allowlist check as taps (`parseInternalDestination`), waits for the route to be shown, then lifts the cover.
- An effect settles once auth has an answer (`:366-371`). An unreachable backend has not said whose session it is, so the photo waits for it.
- The old deleting listener is gone.

**The composer:**
- `MessagesSection.jsx:2505-2522` gives a Main DM's composer a `cameraReturn` (`{ scope: draftScope, place }`). `MessageComposer.jsx:24`, `:101` pass it on.
- `NativeFileInput.jsx:60-66` takes the restored result for its scope through `finishCamera` (`:55`). That is the same finish the live camera return uses (`:79-81`): `deliver` with a fresh session generation, then `onChange`, then `onPickComposerFiles`.
- So the restored photo gets the same checks as a live return: the per-surface type and size check (`checkAttachment`), the 3-attachment limit and its notice, and the account/session boundary.
- If the photo cannot be read, the sheet shows the usual "The photo could not be opened…" message in the reopened conversation.

**The normal path** (process alive) is unchanged except for the record write and clear around `getPhoto`. Those calls cannot throw into it.

## Native

No native change was needed. Capacitor already keeps the camera call and the photo's path across the process death and delivers the result to the page (above); `RoraDevicePlugin.cleanupCaptures` is left as it is. The JS now decides when it is called.

## Tests

- **`rora-frontend/src/platform/captureRestore.test.mjs` (new): 15/15.**
  - The record:
    - write and read, with nothing but a place stored;
    - expiry at 10 min, including a clock set back;
    - a failed write leaves no older record;
    - unreadable records and no storage.
  - The decision table.
  - The controller:
    - restore: opens once, reads with the started session, nothing deleted before the read, one hand-over, only to the matching scope;
    - session before result and result before session;
    - another account: discarded, nothing opens, the photo is not read;
    - missing, expired, or signed out: discarded;
    - cancelled or failed: the record is cleared, nothing opens;
    - another plugin's result: files tidied as before;
    - logout or account change drops the photo, `session_start` keeps it;
    - an unopenable path keeps nothing.
  - Source contracts for the wiring in devicePicker, the bridge, NativeFileInput, MessageComposer and MessagesSection.
  - Each of 9 deliberate mutations of `captureRestore.js` fails at least one test. The mutations were: no account check, no expiry, synchronous hand-over, a failed write keeping the old record, no drop on account change, cancel treated as a photo, an unopenable path still keeping the photo, and two of the read guard (the read never ending, and the files left unprotected during the read). The file was restored byte-identical afterwards.
- **`npm run -s test:mobile`:** 183 tests, 180 pass, 3 skipped, 0 fail. Before: 168, 165 pass, 3 skipped. The 3 skips need macOS with Xcode and existed before.
- **`npm run -s test:account-state`:** 243/243 (unchanged).
- **ESLint** on the 7 changed or new files: clean.
- **`backend-logic`:** `node --test tests/legalArtifactGuard.test.mjs` passes 2/2. No file bound in `shared/legal/release.json` was touched.
- **`npm run -s build`:** passes on the committed tree (prebuild gates 18/18 and 9526/9526; private-data-plane assertion clean). The only warning is the chunk-size one, which was already there.
- **`npm run -s mobile:prepare`** (local, placeholders allowed, no sync): the bundle has one `appRestoredResult` listener, at module level in the entry chunk, before the React root renders.

## Device test (for the lead, on the A16 with a build containing `32d4954a`)

**Setup**
1. Run `adb logcat -c`. In a second shell run `adb logcat -b events | findstr "am_proc_died am_proc_start wm_create_activity"`, and in a third `adb logcat | findstr "appRestoredResult"`.
2. Sign in to the test account. Open a DM (the thread view on the phone, not the list). Type a draft such as `camera restore`. Scroll up a little so the place is visible.

**Killed capture (the defect)**

3. Tap the paperclip → Take photo. Wait until Samsung's camera is in front.
4. Run `adb shell pidof com.rorasocial.app` and note the pid. Run `adb shell am kill com.rorasocial.app`. Run `pidof` again: it must print nothing, and `am_proc_died` must appear for that pid. If `am kill` leaves the process alive, use Developer options → "Don't keep activities" instead (it recreates the activity the same way; turn it off afterwards) and say which was used.
5. Take the photo and tap the check mark.
6. **Expected:**
   - `am_proc_start … com.rorasocial.app`, then `Notifying listeners for event appRestoredResult` / `No listeners found`.
   - Then exactly one addListener for `appRestoredResult` from the page, which is never removed. There is no removal at about +0.8 s as at 12:26:57.862.
   - The app shows only its start screen and the "Loading Rora" / "Opening" spinners. The profile must not be visible (check with `adb shell screenrecord`, frame by frame).
   - Then the same DM opens in the thread view, at the place that was being read.
   - The photo is in the composer as an attachment with its remove ×, and the draft `camera restore` is back.
   - Send it: it arrives as a photo.
   - Where the shell can read it, `adb shell ls /storage/emulated/0/Android/data/com.rorasocial.app/files/Pictures/` lists no `JPEG_*.jpg`.

**Cancelled after a kill**

7. Repeat 3-4, then press Back in the camera. **Expected:** Rora restarts on its start route, nothing opens, nothing is attached, no error is shown.

**Normal path (no kill), for regressions**

8. Take photo, then check mark. **Expected:** attached exactly as before, with no navigation.
9. Take photo, then Back. **Expected:** the sheet closes as before.
10. Choose photos, and Choose files. **Expected:** unchanged.

**Optional**

11. Repeat 3-4, wait more than 10 minutes in the camera, then take the photo. **Expected:** the start route, nothing opens, no photo.

A different account cannot be signed in while the camera is open; that case is covered by the unit tests.

**Not tested here.** Nothing above has run on a device yet. The iPhone is unaffected: iOS uses its own picker in-process and emits no `appRestoredResult`. No backend, API, environment variable or deploy change was made.
