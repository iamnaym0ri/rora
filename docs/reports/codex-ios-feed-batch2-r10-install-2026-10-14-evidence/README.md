# R10 iPhone evidence

Exact source, build, in-place preservation and bounded installed observations for Run18. The complete source checkout is /Users/josh/Projects/rora-ios-feed2-r10. The operative server handoff/rollout copies are in server/.

Execution order: materialize-r10.py; build-r10.py; prepare-artifacts.py; owner safe-stop receipt; boundary-preflight.js; install-r10.py; first-launch-preflight.js; installed-web.js; existing Feed/Friends/grip/Reader observations; final-preflight.js. Device scripts were invoked only at this run's confirmed safe stop through run-phone-probe.py. They are evidence, not an instruction to replay device actions unconditionally.

delivery-disposition.json is the final machine receipt. installation.json's postLaunchPreflight is updated to PASS after validation. All before/after recovery and push hashes match. Raw copied storage and provider/device command output remain private; no auth values are published.

The original installed-web transport timeout is preserved as installed-web-transport-timeout.json. retained-inspection-result.json holds the completed result later retrieved from the same running app; installed-web.json records that retrieval. The initial open-feed.json timeout and successful open-feed-resume.json are distinct. install-harness-adjustment.json records the pre-mutation URL representation correction. cleanup.json retains the screenshot-service limitation and early Search entry sample.

Large *.log build files stay local and accompany the owner archive; build-log-hashes.json and build-steps.json are published. No baseline suites were restarted; mandatory mobile build gates ran as part of producing the deliverable. Independent source reviews are carried by exact immutable identities.

Programmatic inspector actions and DOM measurements are distinguished from physical input. No comment text was entered, no send/like/save/delete/call or live fault fixture was generated. Existing Reader avatar images are positive rendering observations, not a complete media authorization proof.
