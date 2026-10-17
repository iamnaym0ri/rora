# Native fix round 2 — build gate blocker

Task `imac-fix-release`, execution `imac-mvc3jwcc-jm8bb`, responding to release findings #287 on combined R2 `4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35`.

The required native correction cannot be built and tested under this task's current relay permissions. The early `check_go(action="ios-build")` response was:

```json
{"go":false,"reason":"action \"ios-build\" is not in task imac-fix-release.allowed_side_effects []"}
```

Stopped at that gate. No native edits, build, installation, device interaction or production action occurred. The installed R2 state and preservation evidence remain those of [the completed R2 receipt](release-4bc50183-resume.md); no fresh device-state claim is made. This checkpoint is documentation only, not a replacement ios-source or a fix claim.

Read #286/#287 together and fetched exact R2 plus both evidence commits. Both supplied raw-Git SHA-256 pins match:

- `de0d9f56c9ebcf923db1462ce6d90ea8a0f460f1:docs/reports/main-batch4/final-report.md`: `9fd973f7d4e7fd6d74586e88945a6cc5655be1f470f64d5022ccf5bfbee84dfd`.
- `9293399eb1a977785c73b90a350da2b216b36c9a:docs/reports/main-batch4/server/evidence/deploy-verified-r2-4bc50183.txt`: `0f55385b05ae21dd5eecce06674d2f400c2f48262af2a47851a49abd8fecfb93`.

B4-R-IOS-01 remains unresolved: prior physical/native measurements show Reader focus offset 0→388 and Create 214–285 despite scrolling disabled and inset adjustment set to never. The next step remains a Main-scoped native keyboard/focus correction, followed by physical half/full empty composer, Create, Edit and Reply checks. Exact 50,000,000-byte and N+1 local picker verification also remains pending. No additional shared-client finding was established this turn.

Required coordinator action: enable `ios-build` and `ios-install` for this owner-authorized native fix-and-device-test task, then retry it with `relay admin retry imac imac-mvc3jwcc-jm8bb`. The retry must freshly inspect source/device/preservation state and obtain GO before either side effect. This is a relay configuration blocker, not a request to renew the owner's existing authorization.
