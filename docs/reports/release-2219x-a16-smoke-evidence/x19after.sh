#!/usr/bin/env bash
# 2.2.19x after the window (#2624 step 2 end): inbox button, the account switcher's own row (Mail + count), close it,
# open thread 2 (its badge clears) and leave it. Read-only except the taps; never taps a non-current switcher row.
PH="bash C:/Users/Joshua/rora-coordinator/refine/tools/ph.sh"
front() { $PH status 2>&1 | grep -q '"focus": "com.rorasocial.app'; }
val() { $PH web eval "$1" 2>&1 | grep '"value"' | sed 's/^ *"value": //'; }
INBOX="JSON.stringify([...document.querySelectorAll('button[aria-label^=\"Open inbox\"]')].filter(b => b.getBoundingClientRect().width > 0).map(b => b.getAttribute('aria-label')))"
echo "T $(date -u +%H:%M:%S.%3N) inbox on feed: $(val "$INBOX")"
front || { echo "NOT FRONT"; exit 2; }
$PH web tap "document.querySelector('button.main-dock-btn[aria-label=Profile]')" --as android | grep -q '"ok": true' || { echo "profile tap failed"; exit 3; }
sleep 2
front || { echo "NOT FRONT"; exit 2; }
$PH web tap "document.querySelector('button.main-mobile-title-switch')" --as android | grep -q '"ok": true' || { echo "switch tap failed"; exit 3; }
sleep 2.5
echo "T $(date -u +%H:%M:%S.%3N) switcher own row: $(val "(() => { const r = document.querySelector('.main-account-switch-row.is-current'); if (!r) return 'none'; return JSON.stringify({ rows: document.querySelectorAll('.main-account-switch-row').length, mail: !!r.querySelector('.main-account-switch-inbox svg'), count: r.querySelector('.main-account-switch-count-text')?.textContent || null, messages: r.querySelector('.main-account-switch-messages')?.textContent || null }); })()")"
echo "T $(date -u +%H:%M:%S.%3N) inbox in header: $(val "$INBOX")"
$PH shot C:/rw/tmp-scripts/x19-switcher.png >/dev/null 2>&1
front || { echo "NOT FRONT"; exit 2; }
$PH web tap "[...document.querySelectorAll('.main-account-switch-sheet button[aria-label=\"Close\"], button[aria-label=\"Close\"]')].find(b => b.getBoundingClientRect().width > 0)" --as android | grep -q '"ok": true' || { echo "close tap failed"; exit 3; }
sleep 1.5
echo "T $(date -u +%H:%M:%S.%3N) sheet closed: $(val "String(!document.querySelector('.main-account-switch-sheet'))")"
front || { echo "NOT FRONT"; exit 2; }
$PH web tap "document.querySelector('button.main-dock-btn[aria-label=Messages]')" --as android | grep -q '"ok": true' || { echo "messages tap failed"; exit 3; }
sleep 2
$PH web tap "[...document.querySelectorAll('[role=tab], button')].find(b => (b.textContent || '').trim() === 'Direct messages')" --as android >/dev/null 2>&1
sleep 1
echo "T $(date -u +%H:%M:%S.%3N) thread 2 row: $(val "(() => { const r = document.querySelector('.main-thread-row[data-message-list-id=\"2\"]'); return JSON.stringify({ unread: r?.querySelector('.main-unread-count')?.textContent || null }); })()")"
val "document.querySelector('.main-thread-row[data-message-list-id=\"2\"]')?.scrollIntoView({ block: 'center' }); 1" >/dev/null
sleep 0.5
front || { echo "NOT FRONT"; exit 2; }
$PH web tap "document.querySelector('.main-thread-row[data-message-list-id=\"2\"]')" --as android | grep -q '"ok": true' || { echo "thread tap failed"; exit 3; }
sleep 4
echo "T $(date -u +%H:%M:%S.%3N) thread 2 open: $(val "(() => { const b = document.querySelector('button[aria-label=\"Back to conversations\"]'); const r = b?.getBoundingClientRect(); return String(!!(r && r.width && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)))); })()")"
echo "T $(date -u +%H:%M:%S.%3N) inbox after opening: $(val "$INBOX")"
echo "T $(date -u +%H:%M:%S.%3N) thread 2 row after: $(val "(() => { const r = document.querySelector('.main-thread-row[data-message-list-id=\"2\"]'); return JSON.stringify({ unread: r?.querySelector('.main-unread-count')?.textContent || null }); })()")"
