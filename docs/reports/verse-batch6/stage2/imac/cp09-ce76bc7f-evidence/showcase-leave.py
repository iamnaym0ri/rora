from flow import *
scene('verse=gallery-homerail-whitecube-owner-v2&tier=member');tap(label('Open Verse menu'));page('moderation');tap(selector('[data-command-id="showcase:report-wall"]'));tap(selector('[data-role="report-details"]'));type_text('Isolated Showcase report destination.');dismiss();tap(selector('[data-role="report-submit"]'));snap('s5-report-sent');receipts('s5-report-sent');tap(text('Close'))
tap(label('Back to Command Panel'));page('about');tap(text('Leave this Verse'));snap('s5-named-leave-confirm');brief()
