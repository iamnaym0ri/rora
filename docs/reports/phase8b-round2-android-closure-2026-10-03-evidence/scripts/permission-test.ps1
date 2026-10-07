# Round 2 A4: notification permission denied, then granted again (the Settings return), on the A16. The permission
# is changed with pm (what the system Settings toggle does); revoking it makes Android stop the app. The original
# state (granted) is restored at the end. A local fixture v2 delivery while denied checks nothing crashes or posts.
$sp = 'C:\Users\Joshua\AppData\Local\Temp\claude\C--Users-Joshua-projects-rora-android-testing\222ac32e-1e9f-4a7e-ac12-3a8fc16437c8\scratchpad'
. "$sp\rora-tap.ps1" | Out-Null
$perm = 'android.permission.POST_NOTIFICATIONS'
function PermState { ((adbx shell dumpsys package com.rorasocial.app | Select-String "$perm" | Select-Object -First 1).Line.Trim()) }
"before: " + (PermState)
EnsureRoraFront | Out-Null; Attach
"plugin before: " + (Js "window.Capacitor.Plugins.PushNotifications.checkPermissions().then((p) => p.receive)")
"phone before: " + (Js "window.Capacitor.Plugins.RoraDevice.notificationsEnabled().then((r) => JSON.stringify(r))")
adbx shell pm revoke com.rorasocial.app $perm | Out-Null
Start-Sleep -Seconds 2
"process after revoke: " + $(if (Out-One (adbx shell pidof com.rorasocial.app)) { 'alive' } else { 'stopped by Android' })
"after revoke: " + (PermState)
EnsureRoraFront | Out-Null
Start-Sleep -Seconds 6
Attach
"plugin while denied: " + (Js "window.Capacitor.Plugins.PushNotifications.checkPermissions().then((p) => p.receive)")
"phone while denied: " + (Js "window.Capacitor.Plugins.RoraDevice.notificationsEnabled().then((r) => JSON.stringify(r))")
"capability while denied: " + (Js "window.Capacitor.Plugins.RoraDevice.notificationCapabilities().then((r) => JSON.stringify(r))")
# Settings -> Notifications as a person would reach it.
Js "(() => { history.pushState({}, '', '/settings'); window.dispatchEvent(new PopStateEvent('popstate')); return 1; })()" | Out-Null
Start-Sleep -Seconds 3
Js "(() => { const b = [...document.querySelectorAll('button, a')].find((x) => x.checkVisibility() && /^notifications$/i.test(x.textContent.trim())); b?.click(); return Boolean(b); })()" | Out-Null
Start-Sleep -Seconds 3
"settings route: " + (Js "location.pathname + location.search")
"push settings text: " + (Js "(() => { const box = document.querySelector('.main-settings-push'); return box ? box.textContent.replace(/\s+/g, ' ').trim().slice(0, 160) : 'push settings not found'; })()")
"open phone settings button: " + (Js "Boolean([...document.querySelectorAll('button')].find((b) => b.checkVisibility() && /open phone settings/i.test(b.textContent)))")
# A v2 delivery while denied (local fixture): no crash, nothing posted.
Js "window.Capacitor.Plugins.RoraDevice.setNotificationCredential({ credential: 'rpd1.fixture-credential-0001', expiresAt: '2026-11-01T00:00:00.000Z', apiOrigin: 'http://127.0.0.1:8787', detailsPath: '/rora/main/push/display', avatarPath: '/rora/main/push/display/avatar', attachmentTag: '$('ab' * 16)' }).then(() => 'stored')" | Out-Null
Js "window.Capacitor.Plugins.RoraDevice.debugDeliverConversationPush({ data: { v: '2', c: 'directMessages', a: '$('ab' * 16)', e: '980001', g: '$('71' * 16)', n: '1', s: '1' } }).then(() => 'delivered')" | Out-Null
Start-Sleep -Seconds 3
"process after a denied post: " + $(if (Out-One (adbx shell pidof com.rorasocial.app)) { 'alive' } else { 'gone' })
"posted while denied: " + [bool]((adbx shell dumpsys notification --noredact) -join "`n" -split 'mArchive' | Select-Object -First 1 | Select-String "tag=$('71' * 16)")
Js "window.Capacitor.Plugins.RoraDevice.clearNotificationState().then(() => 'cleared')" | Out-Null
# The Settings return: permission granted again, then the app comes back to the front.
adbx shell pm grant com.rorasocial.app $perm | Out-Null
adbx shell input keyevent KEYCODE_HOME | Out-Null; Start-Sleep -Seconds 1
EnsureRoraFront | Out-Null
Start-Sleep -Seconds 6
Attach
"after grant: " + (PermState)
"plugin after grant: " + (Js "window.Capacitor.Plugins.PushNotifications.checkPermissions().then((p) => p.receive)")
"phone after grant: " + (Js "window.Capacitor.Plugins.RoraDevice.notificationsEnabled().then((r) => JSON.stringify(r))")
"push settings after return: " + (Js "(() => { const box = document.querySelector('.main-settings-push'); return box ? box.textContent.replace(/\s+/g, ' ').trim().slice(0, 160) : 'not on screen'; })()")
"push state (server): " + (Js "fetch('https://api.rorasocial.com/rora/main/push/state', { credentials: 'include' }).then((r) => r.json()).then((d) => JSON.stringify({ devices: (d?.devices || []).length, enabled: d?.enabled }))")
