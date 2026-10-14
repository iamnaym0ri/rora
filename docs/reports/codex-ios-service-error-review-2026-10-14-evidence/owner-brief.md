# Immediate repair — owner brief for Android and iMac

Relayed unchanged. Android owns shared implementation;iMac independently reviews exact source and verifies iPhone behavior. This supersedes the earlier small wording repair as acceptance scope. Server continues outage recovery and integration. Publication does not itself certify recipient consumption.

> **Immediate repair — accurate connection and service-error states**
>
> The recent outage was caused by the VPS database being down. Rora misleadingly displayed “no internet connection.” Implement accurate, consistent error presentation on both phones, preserving the existing R10 work and current user data.
>
> **User-facing states**
>
> | Failure | Icon | Message and actions |
> |---|---|---|
> | Confirmed service/API/dependency failure | Subtle face with X-shaped eyes | **“Rora is temporarily unavailable”** — “We’re having trouble on our side. Please try again shortly.” **Try again**, **Close**. |
> | Confirmed device offline | Disconnected Wi-Fi icon | **“You’re offline”** — “Check your Wi-Fi or mobile data, then try again.” **Try again**, **Close**. |
> | Timeout or unreachable service with an uncertain cause | Connection-warning icon | **“Can’t reach Rora”** — “The connection timed out. Check your connection or try again shortly.” **Try again**, **Close**. |
>
> Do not infer a user-side problem from a failed fetch, timeout, DNS error or native network flag alone. An unreachable API can also be a server-side outage. Keep an honest uncertain state when the evidence cannot distinguish them.
>
> **Android — shared implementation**
>
> - Trace the current error handling and correct classification centrally, covering affected startup, Feed, authenticated reads and action callers. Avoid separate platform-specific message logic.
> - Map confirmed server errors, including database/session-service unavailability, to the service state. Use existing structured API error codes where available; coordinate any missing contract with server.
> - Keep authentication, permission, validation and rate-limit errors distinct. A dependency outage must not become “wrong password,” trigger logout or erase a valid session.
> - Build one reusable modal matching Rora’s dark styling: clear icon, concise copy, subtle controls and smooth opening/closing. Implement the X-eyes face as a consistent vector icon.
> - Prevent stacked or repeated modals from simultaneous failed requests. Respect existing overlays, keyboard/focus and accessibility. Background failures must not repeatedly interrupt typing.
> - Keep available content and all drafts/pending operations intact. Close dismisses the notice; it does not discard work.
> - **Try again** retries the relevant safe read or connection check. It must never blindly replay a send, comment, save toggle or other mutation. Preserve existing same-ID, status-first recovery for uncertain actions.
> - Reconnection should recover the affected view without duplicate actions, forced reloads or stale error overlays.
>
> **iMac — independent review and iPhone verification**
>
> - Review the exact shared successor and verify the corresponding WKWebView/native error mappings.
> - Check modal appearance, X-eyes icon, focus, dismissal, keyboard interaction and recovery on iPhone. Android performs the equivalent checks on its phone.
> - Use isolated fixtures for service failure, offline, timeout/unknown, authentication failure, simultaneous failures and recovery. Do not take production services down or manufacture live failed submissions.
> - Carry unaffected evidence forward. Return concrete findings together in one focused review.
>
> **Server coordination and delivery**
>
> Server continues its outage recovery work. Consume its confirmed cause and existing API error contract directly. If dependency failures currently masquerade as credential errors or successful responses, flag that exact backend defect to server; a UI message alone cannot fix it.
>
> Proceed through focused implementation, review and combined-source delivery under existing authority. If no backend change is needed, no API rollout is required. Any new production change must have its concrete scope authorized.
>
> Install the same reviewed combined version on both phones at safe stopping points, preserving freshly inspected accounts, sessions, drafts and pending operations. Publish concise independent installation results, then return the phones for my recheck. **No broad test restart or repeated readiness relays.**
