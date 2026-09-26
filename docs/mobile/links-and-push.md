# B2 links and one-shot remote notification

## Link resources

From `rora-frontend/`, set the actual public identity values and generate files:

```sh
RORA_TRIAL_APPLE_TEAM_ID=ACTUAL_TEAM_ID \
RORA_TRIAL_ANDROID_CERT_SHA256=ACTUAL_COLON_SEPARATED_SHA256 \
RORA_TRIAL_LINK_HOST=ACTUAL_TEST_HOST \
node scripts/mobile/associations.mjs ../docs/mobile/staging/.local/associations
```

Replace the metavariables, not the trial package ID. The generator validates
identity syntax, refuses production/reserved placeholder hosts, and emits JSON
at `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`.
Serve them over trusted HTTPS with JSON content type and no redirect/auth gate.
The site must also provide ordinary browser fallback for the canonical path.
Use the certificate fingerprint of the **installed build**, not an upload key or
a different debug key. The Play signing fingerprint later differs if Play App
Signing uses another certificate.

Copy the generated `App.entitlements` into the iOS App target, set
`CODE_SIGN_ENTITLEMENTS=App/App.entitlements`, enable Associated Domains for the
actual App ID/team, and regenerate its provisioning profile. Do not invent a
Team ID. Android reads `RORA_TRIAL_LINK_HOST` at Gradle build time. Verify on each
phone with cold/warm launch, signed-out return, denied access, and web fallback:

```sh
adb shell pm verify-app-links --re-verify com.rorasocial.trial
adb shell pm get-app-links com.rorasocial.trial
adb shell am start -W -a android.intent.action.VIEW \
  -d 'https://ACTUAL_TEST_HOST/app' com.rorasocial.trial
```

The `.test` loopback host and custom OAuth scheme are local development tools;
they are not evidence of production Universal Links/App Links. Opening `/join/`
or preview navigates to the existing route; the adapter performs no join/claim.

## Push configuration

Only the user ID in `RORA_TRIAL_PUSH_USER_ID` may register. Leave it unset until
an approved test installation is ready. This trial stores one encrypted token in
Redis for 10 minutes; a server-only command consumes it once. There is no send
endpoint, arbitrary recipient argument, production registry or notification outbox.
Registration uses existing session/auth/CSRF/rate-limit boundaries. Logout/account
change or the Stop test control removes transient registration; TTL covers an
unreachable server. Re-register for every additional delivery state test.

For Android, create/select the approved Firebase project, register
`com.rorasocial.trial`, place its client configuration at
`android/app/google-services.json` (ignored), and provide an authorized FCM
service account JSON **only to the server** as a restricted file. Set
`RORA_TRIAL_FCM_SERVICE_ACCOUNT_FILE` to that server path. The sender uses FCM HTTP
v1 with a short-lived OAuth access token. No Firebase project was provisioned here.

For iOS, enable Push Notifications on the real App ID and target, regenerate the
development profile and add `aps-environment=development` through the capability.
APNs delegate forwarding already exists. Put this JSON outside Git, with mode
0600, and set `RORA_TRIAL_APNS_CONFIG_FILE` to its server path:

```json
{"teamId":"ACTUAL_TEAM_ID","keyId":"ACTUAL_KEY_ID","topic":"com.rorasocial.trial","privateKeyFile":"/restricted/path/AuthKey.p8"}
```

Enable the one designated account, sign into the installed app, open Settings,
expand Trial notification check, and select Enable one test notification. Never
print/copy the provider token. From an authorized server environment with the
same isolated Redis/protected-data keys and provider egress:

```sh
node backend-logic/mobileArch/sendPushProof.mjs
```

The current internal Docker network intentionally lacks provider egress. Add only
the approved test-provider connectivity when that project/access exists. The
sender supports APNs **sandbox** and FCM; it sends only a benign generic message
with `/app` as its destination. Provider acceptance is not delivery proof. Tap
navigation refreshes authentication and uses the strict product-route allowlist.
Test foreground, background, ordinary terminated process, denied permission and
logout separately. User force-stop/force-quit differs from ordinary termination;
record OS behavior, not a delivery guarantee. No local notification substitutes
for this remote test. Credentials/capabilities and physical proof remain blocked.

## Official references checked September 21, 2026

- [Capacitor environment requirements](https://capacitorjs.com/docs/getting-started/environment-setup)
- [Capacitor Browser API](https://capacitorjs.com/docs/apis/browser) and [Apple authentication session](https://developer.apple.com/documentation/authenticationservices/aswebauthenticationsession)
- [Capacitor push setup](https://capacitorjs.com/docs/apis/push-notifications)
- [APNs token authentication](https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns)
- [FCM HTTP v1 authentication](https://firebase.google.com/docs/cloud-messaging/send/v1-api)
- [Android association verification](https://developer.android.com/training/app-links/verify-applinks) and [Apple associated domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains)
