# A07 browser reconciliation by spec

Fixture evidence only. Owner a5 directs per-case checks for named touched areas and a representative for other specs. Sampled spec classification is an explicit inference, not independent reproduction of every case. Inherited failures remain failures, not passes. Raw errors are in browser-comparison.json. Skips remain separate. No snapshots or assertions were relaxed.

| Spec | Case disposition and count | Distinct baseline cases | Observed assertion or wait failure |
| --- | --- | --- | --- |
| tests/visual/aesthetic-phone-composer-phase4.spec.ts | pre-existing-case: 5 | 5 | expected "true"; received "false" / received false / locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] [data-role="composer-retry-all"]'); 2 further assertions in raw evidence |
| tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts | pre-existing-case: 5 | 5 | locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] h2').filter({ hasText: 'Aesthetic Feed' }); expected visible / locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] [data-role="search-history"]'); expected 0; received 1 / locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] [data-role="trending-tags"] [data-role="mobile-trending-post"]'); expected 2; received 0 |
| tests/visual/aesthetic-phone-messages-phase5.spec.ts | pre-existing-case: 6 | 6 | received false / locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] [data-role="phone-chat-send-error"]'); expected visible / locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] [data-role="phone-chat-error"]').getByRole('button', { name: 'Retry' }); 2 further assertions in raw evidence |
| tests/visual/aesthetic-phone-phase7-design-compliance.spec.ts | pre-existing-case: 2 | 2 | expected "#000"; received "#020203" / expected /blur\|saturate/i; received "none" |
| tests/visual/aesthetic-phone-phase7-production-risk.spec.ts | pre-existing-case: 1 | 1 | expected >= 1; received 0 |
| tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts | pre-existing-case: 6; load-recovered: 2 | 8 | expected "#050506"; received "#020203" / locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] [data-role="phone-profile"]').locator('.av-phone-profile__empty[data-state="error"]'); expected "posts temporarily unavailable"; received "Could not load this collection.Rora is temporarily unavailableRetry" / expected 2; received 1; 1 further assertions in raw evidence |
| tests/visual/aesthetic-phone-post-focus-phase3.spec.ts | pre-existing-case: 2 | 2 | navigation until "load" / locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] [data-role="post-focus-slide"][data-state="broken-media"]'); expected visible |
| tests/visual/aesthetic-phone-you-phase6.spec.ts | pre-existing-case: 2 | 2 | locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] [data-role="phone-board-detail"] [aria-label="Back to boards"]') / locator('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] [data-role="settings-identity"]'); expected visible |
| tests/visual/appearance-audit.spec.ts | pre-existing-case: 2 | 2 | expected 0; received 1 |
| tests/visual/appearance-onmedia.spec.ts | pre-existing-case: 4 | 4 | Error: verse-hub: light is less readable than dark here / Error: messages: light is less readable than dark here / locator('.main-shell-root.has-shell-background'); expected 1; received 0 |
| tests/visual/appearance-theme.spec.ts | load-recovered: 1 | 1 | Recovered on candidate |
| tests/visual/auth-uuid-compatibility.spec.ts | pre-existing-case: 4 | 4 | getByText('Synthetic acceptance failure'); expected visible / getByText('Synthetic signup failure', { exact: true }).first(); expected visible |
| tests/visual/auth.spec.ts | pre-existing-case: 14 | 14 | Existing screenshot mismatch; expected image unchanged |
| tests/visual/c7-connection-state.spec.ts | pre-existing-case: 4 | 4 | locator('[data-account-status=backend_unavailable]').getByRole('heading', { name: 'No internet connection', exact: true }); expected visible / locator('[data-account-status=backend_unavailable]').getByRole('heading', { name: 'Rora is temporarily unavailable', exact: true }); expected visible / locator('[data-account-status=backend_unavailable]').getByRole('heading', { name: 'Can’t connect to Rora', exact: true }); expected visible; 1 further assertions in raw evidence |
| tests/visual/c7-delete-checkpoint-ui.spec.ts | load-recovered: 2; pre-existing-case: 2 | 4 | getByText(/already sent, but this device could not save its local cleanup/); expected visible / getByRole('menuitem', { name: 'Remove from this phone', exact: true }) |
| tests/visual/channel-hub-design-studio-authority.spec.ts | pre-existing-case: 2 | 2 | locator('[data-studio-root]'); expected visible / locator('[data-role="verse-drawer"]').first(); expected visible |
| tests/visual/channel-hub-layout-selection.spec.ts | pre-existing-case: 16 | 16 | locator('[data-testid=\'verse-studio\']'); expected visible |
| tests/visual/channel-hub-profile-avatar-sidecar.spec.ts | pre-existing-case: 24; pre-existing-spec-sampled: 3 | 24 | locator('.sbw-msg-gutter .sbw-avatar-img').first(); expected 1; received 0 / locator('.sbw-shell') to be visible / locator('.chp-panel') to be visible; 1 further assertions in raw evidence |
| tests/visual/channel-hub-profile-p2.spec.ts | pre-existing-case: 20; pre-existing-spec-sampled: 27 | 20 | locator('.chp-panel') to be visible |
| tests/visual/channel-hub.spec.ts | pre-existing-spec-sampled: 54; pre-existing-case: 1 | 1 | locator('[data-role="command-panel"]').first().locator('[data-command-id="future:open-invite"]').first(); expected visible |
| tests/visual/command-panel-phase4-telemetry.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 2 | 1 | locator('[data-role="operational-telemetry-harness"]'); expected visible |
| tests/visual/command-panel-phase7-health.spec.ts | pre-existing-case: 1 | 1 | locator('[data-role="operational-telemetry-harness"]'); expected visible |
| tests/visual/command-panel-phase8-terminal.spec.ts | pre-existing-spec-sampled: 6; pre-existing-case: 1 | 1 | locator('[data-role="command-execution-harness"]'); expected visible |
| tests/visual/command-panel-recipe-contract-rendering.spec.ts | pre-existing-case: 1 | 1 | locator('[data-role="command-panel"]').first().locator('[data-role="command-panel-section-button"][data-section="analytics"]') |
| tests/visual/draft-preview.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 2 | 1 | expected > 0; received 0 |
| tests/visual/ds-r3-design-studio.spec.ts | pre-existing-spec-sampled: 1; pre-existing-case: 1 | 1 | locator('[data-studio-root]'); expected visible |
| tests/visual/empty-state-activation.spec.ts | pre-existing-spec-sampled: 2; pre-existing-case: 1 | 1 | Error: ENOENT: no such file or directory, open 'C:\rw\main-b4\rora-frontend\.cache\sweep226-suite-base\docs\reports\empty-state-activation-evidence\frames\reader-ink_archive-owner-zero-desktop.png' |
| tests/visual/focusLanding225.spec.ts | pre-existing-case: 6 | 6 | locator('.v-postFocus'); expected 1; received 0 / locator('[data-role="phone-post-focus"]'); expected 1; received 0 |
| tests/visual/inbox-large-text.spec.ts | pre-existing-spec-sampled: 10; pre-existing-case: 1 | 1 | expected 1; received 2 |
| tests/visual/inbox-row-large-text.spec.ts | pre-existing-case: 1 | 1 | expected true; received false |
| tests/visual/inbox-self-verse.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 1 | 1 | locator('.main-inbox-row').filter({ hasText: 'asked to join' }).first().getByRole('button', { name: 'Approve', exact: true }); expected visible |
| tests/visual/joined-aesthetic-deep-link.spec.ts | pre-existing-case: 3 | 3 | expected /\/main\/feed/; received "http://127.0.0.1:4183/verse/aesthetics/feed/item?postId=7201" / expected /\/main\/feed/; received "http://127.0.0.1:4183/verse/aesthetics/feed" / expected 0; received 1 |
| tests/visual/large-display-capture.spec.ts | pre-existing-case: 1 | 1 | Missing committed screenshot baseline |
| tests/visual/large-display-scaling.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 2 | 1 | expected null; received "2" |
| tests/visual/legal-completion.spec.ts | pre-existing-case: 1 | 1 | getByRole('dialog', { name: 'Acceptance Required' }); expected visible |
| tests/visual/legal-pages.spec.ts | pre-existing-spec-sampled: 7; pre-existing-case: 1 | 1 | expected true; received false |
| tests/visual/legal-refresh.spec.ts | pre-existing-case: 1 | 1 | getByRole('heading', { name: 'Unable to check account status' }); expected visible |
| tests/visual/legal-update.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 1 | 1 | getByRole('heading', { name: 'Privacy Policy', exact: true }); expected visible |
| tests/visual/login-landing.spec.ts | pre-existing-case: 1 | 1 | Error: expect(received).toMatchObject(expected) |
| tests/visual/look-into-native-communication.spec.ts | pre-existing-case: 1 | 1 | locator('.main-native-conversation-context.is-reader'); expected "Notes on memory"; received "Preview unavailableScience fictionA Memory Called Empire" |
| tests/visual/media-delivery-ux.spec.ts | load-recovered: 1 | 1 | Recovered on candidate |
| tests/visual/messages-profile-return-history.spec.ts | pre-existing-case: 11; fixture-repaired: 1 | 12 | expected "5102"; received "5194" / expected "5102"; received "5197" / expected <= 2; received 180; 4 further assertions in raw evidence |
| tests/visual/messages-read-credit.spec.ts | pre-existing-case: 2 | 2 | expected >= 4; received 1 / expected >= 3; received 1 |
| tests/visual/messages-realtime-polling.spec.ts | pre-existing-case: 1 | 1 | expected <= 1; received 4 |
| tests/visual/messages-repick-attached.spec.ts | pre-existing-case: 2 | 2 | event "filechooser" |
| tests/visual/mobile-batch2-quality.spec.ts | pre-existing-spec-sampled: 3; pre-existing-case: 1 | 1 | expected "column"; received "" |
| tests/visual/mobile-channel-hub-phase7.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 8 | 1 | locator('[data-region-policy="four_region_chat"]') to be visible |
| tests/visual/mobile-feed-phase2.spec.ts | pre-existing-case: 2 | 2 | locator('.main-media-tile').first().getByRole('button', { name: 'Open comments' }) / locator('.main-feed-stream > .main-empty-state'); expected visible |
| tests/visual/mobile-feed-ui-refinement.spec.ts | pre-existing-case: 4 | 4 | getByRole('heading', { name: 'Joined Verse Feed' }); expected visible / locator('.main-mobile-search-sheet'); expected /is-closing/; received "main-mobile-sheet main-mobile-search-sheet is-users-search has-history is-top is-swipeable" / locator('.main-inbox-overlay.is-mobile-sheet').locator('.main-inbox-row'); expected 7; received 0; 1 further assertions in raw evidence |
| tests/visual/mobile-final-qa-phase7.spec.ts | pre-existing-spec-sampled: 2; pre-existing-case: 1 | 1 | locator('.main-share-public-shell.is-phone-share'); expected visible |
| tests/visual/mobile-logic-parity-main.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 3 | 1 | getByRole('button', { name: 'Open settings' }); expected visible |
| tests/visual/mobile-logic-parity-verse-runtime.spec.ts | pre-existing-spec-sampled: 5; pre-existing-case: 1 | 1 | locator('[data-region-policy="four_region_chat"]') to be visible |
| tests/visual/mobile-messages-phase3.spec.ts | pre-existing-case: 8 | 8 | getByRole('button', { name: 'Direct messages, 3 open' }); expected visible / locator('.main-chat-row .main-chat-row-reply').first() / expected 414.40000000000003; received 444; 3 further assertions in raw evidence |
| tests/visual/mobile-overview-phase6.spec.ts | pre-existing-case: 5 | 5 | locator('.main-overview-mobile-slot-chip').first(); expected /verse-search-banner\.gif/; received "radial-gradient(circle at 82% 18%, rgba(132, 138, 153, 0.18), rgba(0, 0, 0, 0) 38%), linear-gradient(135deg, rgb(23, 25, 30) 0%, rgb(8, 9, 12) 54%, rgb(26, 28, 33) 100%)" / locator('.main-overview-subaccount-sheet'); expected "true"; received "false" / locator('[data-role="verse-membership-preview"]').locator('.main-vmw-preview-hero'); expected /reader-hero\.jpg/; received "none" |
| tests/visual/mobile-phase3-experience.spec.ts | pre-existing-spec-sampled: 2; pre-existing-case: 1 | 1 | locator('.auth-entry-oauth-btn.is-apple'); expected 0; received 1 |
| tests/visual/mobile-share-phase5.spec.ts | pre-existing-spec-sampled: 4; pre-existing-case: 1 | 1 | navigation until "load" |
| tests/visual/mobile-shell-phase1.spec.ts | pre-existing-case: 4 | 4 | expected >= 53; received 0 / getByRole('button', { name: 'Open Search users' }) |
| tests/visual/mobile-stability-refinement.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 2 | 1 | getByRole('button', { name: 'Settings' }) |
| tests/visual/mobile-verse-runtime-phase7.spec.ts | pre-existing-spec-sampled: 5; pre-existing-case: 1 | 1 | locator('.rora-verse-runtime.is-phone .verse-nav-loading-screen'); expected visible |
| tests/visual/mobile-verses-phase4.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 7 | 1 | expected 3; received 0 |
| tests/visual/native-journal-durability.spec.ts | pre-existing-case: 1 | 1 | Timed out before the asserted state |
| tests/visual/oauth-account-link.spec.ts | pre-existing-case: 1 | 1 | getByRole('button', { name: 'Log in', exact: true }) |
| tests/visual/owner-control-room.spec.ts | pre-existing-spec-sampled: 2; pre-existing-case: 1 | 1 | locator('.vop-root'); expected visible |
| tests/visual/parking-repairs.spec.ts | pre-existing-spec-sampled: 2; pre-existing-case: 1 | 1 | locator('.main-myverses-showcaseHeroTitleWrap h3'); expected "Race winner"; received "Older favourite" |
| tests/visual/phase10b-evidence.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 1 | 1 | getByText('Rora support'); expected visible |
| tests/visual/profile-preview-mutual-friends.spec.ts | pre-existing-spec-sampled: 7; pre-existing-case: 1 | 1 | expected >= 63; received 41.59375 |
| tests/visual/reader-closeout.spec.ts | pre-existing-spec-sampled: 48; pre-existing-case: 1 | 1 | expected true; received false |
| tests/visual/reader-deep-recon-b.spec.ts | pre-existing-case: 2 | 2 | locator('.rd-work').first() |
| tests/visual/reader-deep-recon.spec.ts | pre-existing-case: 1 | 1 | locator('.rd-latest') |
| tests/visual/reader-final-polish.spec.ts | pre-existing-spec-sampled: 9; pre-existing-case: 1 | 1 | Error: expect(received).toEqual(expected) // deep equality |
| tests/visual/reader-layout-selection.spec.ts | pre-existing-spec-sampled: 10; pre-existing-case: 1 | 1 | locator('[data-testid=\'verse-studio\']'); expected visible |
| tests/visual/reader-layouts.spec.ts | pre-existing-spec-sampled: 5; pre-existing-case: 1 | 1 | locator('.ra-dockbar'); expected visible |
| tests/visual/reader-participation.spec.ts | pre-existing-spec-sampled: 1; pre-existing-case: 1 | 1 | locator('[data-role="reader-view"]').locator('[data-role="reader-discussion"]').getByRole('button', { name: 'Reply', exact: true }) |
| tests/visual/reader-phase5.spec.ts | pre-existing-case: 1 | 1 | locator('[data-role="reader-setup"]'); expected visible |
| tests/visual/reader-responsive-a11y.spec.ts | pre-existing-case: 1 | 1 | Error: expect(received).toEqual(expected) // deep equality |
| tests/visual/reader-stabilization.spec.ts | pre-existing-spec-sampled: 8; pre-existing-case: 1 | 1 | expected /\/verse\/reader-stabilization\//; received "about:blank" |
| tests/visual/reader-work-file-upload.spec.ts | load-recovered: 1; pre-existing-case: 1 | 2 | locator('[data-role="reader-view"]'); expected visible |
| tests/visual/reader-work-header.spec.ts | pre-existing-spec-sampled: 2; pre-existing-case: 1 | 1 | Error: page.evaluate: TypeError: Cannot read properties of null (reading 'getBoundingClientRect') |
| tests/visual/recent-searches.spec.ts | pre-existing-spec-sampled: 6; pre-existing-case: 1 | 1 | getByRole('region', { name: 'Recent searches' }).locator('.main-recent-search-list').locator('li'); expected 6; received 4 |
| tests/visual/resource-packs-command-panel.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 5 | 1 | locator('[data-region-policy="four_region_chat"], .v-chat') to be visible |
| tests/visual/rora-tutorial-devices.spec.ts | pre-existing-spec-sampled: 4; pre-existing-case: 1 | 1 | locator('.rora-checklist-fab'); expected visible |
| tests/visual/rora-tutorial.spec.ts | fixture-repaired: 1; pre-existing-case: 1 | 2 | Fixture timing precondition repaired; candidate and baseline pass; original bound fails under negative control / locator('.rora-checklist.is-phone .rora-checklist-fab'); expected visible |
| tests/visual/self-verse-command-launcher.spec.ts | pre-existing-spec-sampled: 4; pre-existing-case: 1 | 1 | expected >= 104; received 74 |
| tests/visual/settings-vc-polish.spec.ts | pre-existing-case: 5 | 5 | locator('#settings-danger').getByRole('combobox', { name: 'Choose Verse or all populated Verses' }) / expected >= 38; received 36 / locator('[data-role="vc-room-harness"]'); expected attached |
| tests/visual/shell-account-actions.spec.ts | pre-existing-case: 1 | 1 | locator('.main-mobile-action-row') |
| tests/visual/showcase-layouts.spec.ts | pre-existing-spec-sampled: 14; pre-existing-case: 1 | 1 | expected /^https?:\/\//; received "/verses/990701/showcase/works/8101/image" |
| tests/visual/showcase-owner-polish-r1.spec.ts | pre-existing-spec-sampled: 9; pre-existing-case: 1 | 1 | expected 1; received 2 |
| tests/visual/showcase-owner-polish-r2.spec.ts | pre-existing-spec-sampled: 9; pre-existing-case: 1 | 1 | locator('[data-role="showcase-discussion"]').locator('.sw-sec .ct'); expected "3 comments" |
| tests/visual/showcase-owner-polish-r3.spec.ts | pre-existing-spec-sampled: 4; pre-existing-case: 1 | 1 | expected 1; received 2 |
| tests/visual/showcase-owner-polish-r4.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 3 | 1 | locator('#sw-disc-text'); expected visible |
| tests/visual/showcase-phase5.spec.ts | pre-existing-spec-sampled: 1; pre-existing-case: 1 | 1 | locator('[data-role="wall-grid"]'); expected not "Unreleased Draft" |
| tests/visual/showcase-phase6.spec.ts | pre-existing-spec-sampled: 12; pre-existing-case: 1 | 1 | getByRole('button', { name: 'New work' }); expected 1; received 0 |
| tests/visual/signup-redesign.spec.ts | pre-existing-spec-sampled: 8; pre-existing-case: 1 | 1 | expected true; received false |
| tests/visual/startup-reconnect.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 6 | 1 | getByRole('heading', { name: 'Rora can’t be reached', exact: true }); expected visible |
| tests/visual/switchboard-r3a.spec.ts | pre-existing-case: 1 | 1 | locator('#sbw-frame, .sbwh-reference').first() to be visible |
| tests/visual/switchboard-r3b.spec.ts | pre-existing-spec-sampled: 14; pre-existing-case: 1 | 1 | locator('.sbw-shell') to be visible |
| tests/visual/switchboard-r4b.spec.ts | pre-existing-spec-sampled: 18; pre-existing-case: 1 | 1 | locator('.sbw-shell') to be visible |
| tests/visual/switchboard-r5b.spec.ts | pre-existing-spec-sampled: 12; pre-existing-case: 1 | 1 | locator('.sbw-shell') to be visible |
| tests/visual/switchboard-r6a.spec.ts | pre-existing-spec-sampled: 22; pre-existing-case: 1 | 1 | locator('.sbw-shell') to be visible |
| tests/visual/switchboard-r6b.spec.ts | pre-existing-spec-sampled: 3; pre-existing-case: 1 | 1 | locator('.sbw-context'); expected "complementary" |
| tests/visual/switchboard-responsive-parity.spec.ts | pre-existing-spec-sampled: 1; pre-existing-case: 1 | 1 | locator('#sbw-frame') to be visible |
| tests/visual/tablet-layout.spec.ts | pre-existing-spec-sampled: 15; pre-existing-case: 1 | 1 | Existing screenshot mismatch; expected image unchanged |
| tests/visual/translation-gate-evidence.spec.ts | pre-existing-case: 1 | 1 | locator('.rd-broadsheet'); expected visible |
| tests/visual/verse-assembly-overlay.spec.ts | pre-existing-case: 1 | 1 | locator('[data-testid=\'verse-generate\']').getByRole('button', { name: 'Back' }); expected visible |
| tests/visual/verse-b6-channel-context-denial.spec.ts | pre-existing-spec-sampled: 8; pre-existing-case: 1 | 1 | getByRole('button', { name: /Close (People\|Material\|References?\|context)/i }) |
| tests/visual/verse-b6-channel-continuity.spec.ts | pre-existing-spec-sampled: 8; pre-existing-case: 1 | 1 | getByRole('button', { name: 'Exit Verse', exact: true }) |
| tests/visual/verse-b6-channel-corrections.spec.ts | pre-existing-spec-sampled: 9; pre-existing-case: 1 | 1 | locator('[data-role=command-panel-item]').filter({ hasText: /Create room/i }).first() |
| tests/visual/verse-b6-channel-history.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 2 | 1 | getByRole('button', { name: 'Earlier messages', exact: true }) |
| tests/visual/verse-b6-channel-inputs.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 5 | 1 | getByRole('dialog', { name: 'GIF picker' }).locator('.main-gif-modal-card') |
| tests/visual/verse-b6-channel-integration.spec.ts | pre-existing-spec-sampled: 10; pre-existing-case: 1 | 1 | expected 1; received 0 |
| tests/visual/verse-b6-channel-recovery.spec.ts | pre-existing-spec-sampled: 14; pre-existing-case: 1 | 1 | getByText('99', { exact: true }); expected visible |
| tests/visual/verse-b6-channel-studio.spec.ts | pre-existing-spec-sampled: 8; pre-existing-case: 1 | 1 | getByRole('dialog').getByRole('button', { name: 'Close', exact: true }) |
| tests/visual/verse-b6-channel.spec.ts | pre-existing-spec-sampled: 11; pre-existing-case: 1 | 1 | expected <= 474; received 511.734375 |
| tests/visual/verse-b6-design-projection.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 4 | 1 | expected >= 2; received 1 |
| tests/visual/verse-b6-frame.spec.ts | pre-existing-spec-sampled: 18; pre-existing-case: 1 | 1 | getByRole('alert'); expected "upload could not be read" |
| tests/visual/verse-b6-reader-c.spec.ts | pre-existing-spec-sampled: 13; pre-existing-case: 1 | 1 | Error: page.evaluate: TypeError: Failed to fetch dynamically imported module: http://127.0.0.1:4183/node_modules/.vite/deps/react.js |
| tests/visual/verse-b6-reader-operations.spec.ts | pre-existing-spec-sampled: 17; pre-existing-case: 1 | 1 | getByRole('button', { name: 'More', exact: true }) |
| tests/visual/verse-b6-showcase-device-chooser.spec.ts | pre-existing-case: 1 | 1 | Error: page.evaluate: TypeError: Failed to fetch dynamically imported module: http://127.0.0.1:4183/node_modules/.vite/deps/react.js |
| tests/visual/verse-b6-showcase-inputs.spec.ts | pre-existing-spec-sampled: 5; pre-existing-case: 1 | 1 | Error: expect(received).toEqual(expected) // deep equality |
| tests/visual/verse-b6-showcase-operations.spec.ts | pre-existing-spec-sampled: 8; pre-existing-case: 1 | 1 | getByText('Work saved. Its current review status could not be checked.', { exact: true }); expected visible |
| tests/visual/verse-b6-showcase-resource-inputs.spec.ts | pre-existing-spec-sampled: 1; pre-existing-case: 1 | 1 | locator('[data-role=resource-create-text]') |
| tests/visual/verse-b6-showcase-review-fixes.spec.ts | pre-existing-spec-sampled: 7; pre-existing-case: 1 | 1 | getByRole('button', { name: 'Back to Verse menu', exact: true }) |
| tests/visual/verse-b6-showcase-secondary.spec.ts | pre-existing-spec-sampled: 7; pre-existing-case: 1 | 1 | locator('[data-role=showcase-discussion]'); expected visible |
| tests/visual/verse-b6-showcase-studio.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 8 | 1 | locator('[data-visual-slot="hero"]'); expected "-1" |
| tests/visual/verse-b6-showcase.spec.ts | pre-existing-spec-sampled: 7; pre-existing-case: 1 | 1 | expected true; received false |
| tests/visual/verse-invite-share-sheet.spec.ts | pre-existing-case: 1 | 1 | locator('[data-role="share-invite-harness"]') to be visible |
| tests/visual/verse-resources-channel-hub.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 7 | 1 | locator('[data-region-policy="four_region_chat"], .v-chat') to be visible |
| tests/visual/verse-resources-command-panel.spec.ts | pre-existing-spec-sampled: 2; pre-existing-case: 1 | 1 | locator('[data-command-id="resources:status"]'); expected visible |
| tests/visual/verse-settings-managers.spec.ts | pre-existing-case: 1 | 1 | locator('#verse-settings-verse-lifecycle') |
| tests/visual/verse-studio-theme-proof.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 1 | 1 | locator('[data-testid=\'verse-studio\']'); expected visible |
| tests/visual/verse-studio.spec.ts | pre-existing-spec-sampled: 8; pre-existing-case: 1 | 1 | locator('[data-testid=\'verse-studio\']'); expected visible |
| tests/visual/verses.spec.ts | pre-existing-case: 1; pre-existing-spec-sampled: 1 | 1 | locator('.main-verse-library-cardBadge').filter({ hasText: 'Channel Hub' }).first(); expected visible |
