# Proposed Privacy r8 — exact changes for review

**Proposed document:** `privacy:2026-09-13.r8:6514b3ab595a06aa` (SHA256 `6514b3ab595a06aa60163cb9d5f31808497a33fcbe03436dfa911a64112ba753`)
**Stated baseline:** `privacy:2026-09-12.r7:8724ced99a5003a0` (the r7 candidate, itself unapproved). r8 contains every r7 paragraph unchanged and adds the three paragraphs below.
**Document in effect today:** `privacy:2026-09-05:067c5d437baa43d7` — section B shows every paragraph-level difference from it.
**Superseded drafts** (never approved, selected or published; removed from the catalog while nothing referred to them):
- `privacy:2026-09-13.r8:ce00cce6fef49cc2` — the first r8 text: it did not say where recovery copies are stored, and it predated message encryption.
- `privacy:2026-09-13.r8:e8a45b494378e627` — the second r8 text: it called verification codes and invitation links encrypted, although they are kept only as keyed or one-way hashes, and it described session records as already encrypted before the rollout.

Status: preparation for review only. Nothing here approves, publishes, selects or schedules a document; `current`, `upcoming`, the release selection and the Terms (T19) are unchanged, and no notice was sent.

## A. Against the stated baseline (r7)

### Information observed or derived during use (#p3) — appended as the final paragraph

+ Rora keeps operational counts of accounts: how many exist, how many were registered or deleted on each day, and an estimate of how many were recently in use, derived from sign-in sessions that are still retained. The daily counts contain dates and numbers, not birthdays, email addresses or session identifiers. They are used to operate and plan the service and are not used to profile you. Platform staff who are already permitted to look up accounts can also see the newest accounts by handle. This is separate from the paused audience measurement described above.

### Retention, deletion and remaining copies (#p10) — appended as the final paragraph

+ Encrypted recovery copies of the database, stored files and service configuration are made daily and are currently kept for seven days. They are stored on the same server that runs the service, so they help recover from mistakes and software or data failures but would not survive the loss of that server together with its storage. Each copy is encrypted to a recovery key that is not kept on that server. A restored copy is checked against current deletion and restriction records before it is used, so information you removed is not brought back into service, but the copy itself remains until it expires. Information removed from, or newly encrypted in, the live service can therefore remain in recovery copies for up to that period. The daily account counts described above are aggregate numbers and are kept while they are needed to operate the service.

### International processing and security (#p12) — appended as the final paragraph

+ Some stored information is additionally protected with keys that Rora’s servers hold separately from the database. As this protection is rolled out, sign-in session records, account email addresses, birthdays and the text of private messages and conversation previews are stored encrypted, and verification codes and invitation links are stored only in a form that cannot be turned back into the code or link, so a copy of the database alone reveals less. This is not end-to-end encryption: Rora’s systems decrypt the encrypted information when it is needed to provide the service, for example to show you your messages, to send you a sign-in code, or for authorized staff to review a report. It does not cover everything Rora stores: posts and comments shown to their audience, usernames and profile details, attached files, and information about who communicated with whom and when are protected by access controls rather than by this additional protection. It does not replace the access limits, retention limits and audience choices described elsewhere in this notice.

## B. Against the document in effect (privacy:2026-09-05:067c5d437baa43d7)

Lines starting with `-` are in the document in effect and not in r8; lines starting with `+` are in r8 and not in the document in effect. Differences that come from r5–r7 are included, because none of those candidates is in effect either.

### Who operates Rora and what this notice covers (#p1)

+ Rora is operated by Joshua Nyamori, known publicly as naym0ri, from Texas, United States. Contact rora-contact@rorasocial.com. In this notice, “Rora,” “we” and “us” refer to that operator. Use that inbox for privacy questions, your information or this notice. The Contact page provides instructions for people with or without an account.

+ This notice covers Rora’s websites, waitlist, registration, Main, Verses, messages, media, recommendations, optional connections, support and safety operations. It also covers information still held from earlier features. Describing an optional feature does not mean that it is enabled for everyone or in every country.

+ Main is your account-level home for identity, activity and participation across Rora. A Verse is a social environment within Rora with its own purpose, membership and experience. Verse-specific profiles can look different but remain linked to your account internally. A Verse is not automatically a separate company or an isolated database.

+ Acknowledging this Privacy Policy records that this notice was presented to you. It is separate from agreeing to the Terms and from consent to a particular optional use. Where consent is required, we must obtain it for that purpose and provide a way to withdraw it.

### Information you provide (#p2)

+ Before registration, we receive the birthday you submit to check eligibility. The screen uses a session cookie and a temporary decision record to keep that registration consistent and limit immediate retries. The decision record contains a session-derived identifier, result, expiry, a protected birthday comparison value for an eligible result and, when issued, a linked signup token. It does not contain the birthday, email, IP address or provider identity. Receiving and checking the submitted birthday is still processing personal information; ordinary connection and security records can also exist before an account is created.

+ The birthday screen runs before a new email verification record or signup connection to Google or Discord is started. Continuing registration provides account information such as email, username, authentication information and your full date of birth. Password authentication stores a password hash. Eligible but unfinished registrations can have temporary verification and provider records. An existing-account sign-in can receive provider information to look for a linked account; it does not create a new account without the signup checks. A separate waitlist submission contains your email and any optional information you choose to provide.

+ Profiles can contain a display name, biography, photos, background images and links. We record account and Verse settings, memberships, follows, invitations, blocks, join requests and referrals. Required fields are identified in the form; optional profile details are your choice.

+ Your content includes posts, replies, private and group messages, channel messages, attachments, Reader works, Showcase uploads, captions, saved items, boards, references and edits. Verse creation and administration can include a requested name or address, description, setup brief, audience choice, image choices, crop information, revisions and ownership changes.

+ Help requests, reports, appeals and feedback contain the contact details, explanations, links, files and diagnostics you provide. The operator may add restricted case notes. Provide only what is needed, especially about other people. Do not send passwords, verification codes or illegal images.

+ Codes, reservations, claims, referral records or existing account entitlements may be recorded where those features are used. Rora is currently free. These records do not mean that Rora collects payment-card details or that a future paid benefit has been promised.

### Information observed or derived during use (#p3)

+ Using Rora generates technical information such as IP addresses, browser and device details, session identifiers, request timing, response status and errors. Infrastructure and security services also process authentication attempts, rate-limit information and access records. Application diagnostics are minimized, but technical records and identifiers can still be personal information.

+ Participation produces presence and last-seen information, delivery and read state, notifications, membership activity and event counts. These support communication and account features. A notification can reveal activity to its recipient even if they do not open the underlying content.

+ Where learning is enabled, discovery uses interactions such as impressions, clicks, joins, dismissals, likes, saves, searches, time spent and return visits. These can produce interest or taste profiles, weights, numerical representations called vectors, and similarity scores. Information linked to an account or persona does not become anonymous just because it is a number or an inference.

+ Safety and operations can produce reports, content snapshots, review outcomes, case notes, audit trails, scoped support-access records and operational exports. Earlier platform staff notes about identified accounts include text, author identity and role, and creation or edit times. New portal note entry and ordinary note browsing are paused pending their purpose, access and retention review. Necessary support and legal case records remain separate. Privileged-action records can include the operator’s identity, role, IP address and session reference, the action and time, affected account or content references, and details of the action. They can concern both the operator and the people affected. AI accounting separately records routing, attempts, usage totals, timestamps and associated account, Verse or run identifiers. Such accounting is distinct from a raw prompt or a model’s training data.

+ New internal audience measurement and its dashboard are paused in this release. Earlier daily records are restricted for review. They contain counts and dates rather than individual birthdays or session identifiers, but small groups and comparisons can still reveal personal information. Only actually observed activity is treated as measured; unavailable historical figures are not reconstructed from current birthdays. Releasing or retaining statistics as anonymous requires more than removing names or hiding small numbers.

+ Rora keeps operational counts of accounts: how many exist, how many were registered or deleted on each day, and an estimate of how many were recently in use, derived from sign-in sessions that are still retained. The daily counts contain dates and numbers, not birthdays, email addresses or session identifiers. They are used to operate and plan the service and are not used to profile you. Platform staff who are already permitted to look up accounts can also see the newest accounts by handle. This is separate from the paused audience measurement described above.

### Information from other people and services (#p4)

+ Other people may mention, invite or message you, upload material about you or report a concern involving you. This can include information about someone who does not use Rora. Contact us if your information appears on Rora and you need help or wish to exercise applicable rights.

+ If an available Google or Discord sign-in option is used, the provider supplies the identifiers and account information allowed by that connection, which can include email, name or profile image. Rora keeps linking and authentication state for the connection. Provider permission screens and the feature itself explain the access requested.

+ An enabled Spotify connection can supply authorized listening or activity information and account identifiers; Rora also stores the authorization state needed to maintain it. GIF search, external media and calling features use their providers when available and requested. A provider may receive network information when your browser contacts it.

+ Discovery material may come from licensed or otherwise permitted sources, including Pexels, with images, source links, creator names, captions, tags and source or license metadata. External links and attribution are not permission for every further use. Rora’s use must remain within the applicable permission chain.

+ Basic Discord linking uses identity and email scopes for account access. Importing a Discord profile is a separate optional action that requests connection information. Imported display names, avatar and supported verified account names start visible only to you. You can explicitly choose a wider supported audience in Settings. Removing the Rora link removes its stored profile import; Discord app authorization is managed separately in Discord User Settings, Authorized Apps. Rora does not use Discord API data for recommendation profiling.

### Purposes and legal grounds (#p5)

+ We use information to register and authenticate accounts, apply the age requirement, deliver requested content and messages, manage membership and permissions, store settings, administer ownership changes and handle recovery or deletion.

+ We also use information for search and recommendations, interest profiles where enabled, assisted Verse setup, service reliability, security, fraud prevention, moderation, appeals, support, cost management and legal requests. New internal audience measurement is paused. Reusing birthdays or session activity for that separate purpose requires a necessity, compatibility and privacy assessment before it begins; an eligibility check does not establish a need for statistics. The information needed depends on the feature and purpose; providing an account does not make every optional use necessary.

+ Where EU or UK data-protection law applies, we rely on contract necessity for the core account and communication functions you request; legitimate interests for proportionate security, reliability, support, service administration and appropriate recommendations; legal obligations where a specific law requires processing; and consent where the particular optional processing or browser technology requires it. Relevant legitimate interests include keeping the service usable and safe, administering the requested service, and helping people find relevant environments. Those interests must be balanced against your rights and expectations, with particular care for teenagers. Reusing birthdays or session information for audience measurement requires assessment of that purpose and its compatibility with the original use; describing it here does not replace that assessment or any consent required by law.

+ You can object to processing based on legitimate interests, including related profiling. We will consider your circumstances and stop unless an applicable legal ground permits continuation. You can withdraw consent for future processing without changing the lawfulness of processing before withdrawal. We do not rely on your acknowledgment of this notice as blanket consent.

+ Before introducing a materially different purpose, we will assess it and explain it, with a separate choice where required. A reference to possible future technology or paid features does not authorize unrelated uses now.

### Audiences, identity and access (#p6)

+ Other people’s access depends on the feature, publication status, current audience rules and their permissions. Public profiles and published work can be viewed, copied or redistributed beyond your immediate membership. Different Verse profiles are not a guarantee that people cannot connect your identities from recognizable information.

+ Public Verses can be discovered; unlisted means reduced discovery, not a guarantee of secrecy to someone with a link. Invite-only access requires an authorized membership. Room and channel permissions can further limit participation within a Verse. Visibility labels alone do not make all attached files, publications or existing recipient copies confidential.

+ Verse owners and moderators administer the environment within the roles Rora gives them. They are not automatically Rora staff and do not receive all account information or unrelated conversations. The operator has separate platform administration, safety and support responsibilities. Some support access is specifically scoped and time-limited; Rora does not promise that every administrative path has the same restriction.

+ Authorized platform moderators and administrators use an internal portal for account lookup, moderation and support within their assigned permissions. Ordinary account lookup shows account identifiers, usernames and signup dates; it does not offer email-fragment search or display account email addresses. A dedicated contact-address lookup and portal staff-note entry and browsing are paused pending their purpose, access and retention review. Support correspondence can still contain contact details you provide for that request. Relevant permissions also allow access to content, reports, appeals and moderation history; bug reports and feedback have a separate administrator permission. These platform permissions are distinct from a local Verse role.

+ Routine privileged-action views show limited action metadata. More detailed records needed for a privacy or retention review are restricted to an authorized, assigned operator task. Critical contact disclosure and reviewed record changes require an audit record; some older operational actions use best-effort logging. We do not promise that every action or access produces an identical or complete audit trail. Access must serve its authorized purpose and does not permit unrelated browsing or disclosure.

+ Room Network and Channel Hub organize conversations and participation. Reader is for written publications; Showcase Wall presents uploaded work. Main may display eligible published work from joined Verses under its access rules. Private conversations are not redistributed into Main as published work. Aesthetic is a Rora-made environment with its own discovery and learning features.

+ A file has its own delivery path as well as a page or message audience. Restricted uploads must use a supported protected path; a feature may be unavailable while its file protection is being completed. Do not use Rora as a confidential document vault. People who legitimately receive material may retain or share their own copies, and changing an audience cannot retrieve copies they already hold.

+ Rora does not provide end-to-end encryption for these conversations. Authorized service providers and the operator may process information needed to operate, secure or lawfully administer the service. Uploaded files can contain embedded information such as camera details or location metadata; we do not promise universal metadata removal. Remove sensitive metadata before uploading.

### Recommendations, inferred interests and your controls (#p7)

+ Rora uses information to recommend Verses and eligible content, order feeds, find similar material and offer search or aesthetic discovery. Recommendations can combine your interactions and inferred interests with content characteristics, membership, freshness, aggregate activity and other enabled signals. Different surfaces need not use the same ordering.

+ You can use the available settings to stop personalization or learning, pause taste tracking, turn off saved search history, or reset covered history and inferred profiles. These are different choices: stopping future learning does not itself erase information already held, and disabling personalized ordering does not stop security or service records. Reset removes the covered history and profiles and keeps learning paused. Restarting learning after reset is temporarily unavailable during this MVP. A reset can also pause learning that uses linked account or persona histories.

+ When saved search history is off, a submitted query can still be used to return that search’s results. It should not be copied into saved search history, a search-event profile or a persistent query-embedding cache. Your browser may separately hold search or interface state; clear it using the feature’s controls or browser settings.

+ Recommendations are estimates and may be inaccurate or repetitive. You can change choices, dismiss suggestions and request correction or objection through Contact. Rora does not use a discovery score to decide credit, employment or comparable legal entitlements. Safety restrictions have their own review route; this statement does not mean that all moderation is manual.

+ Turning Verse Hub personalization or learning off stops new collection and durably queues deletion of collected Hub event history, taste profiles, checkpoints and derived per-user weights. Cleanup is retried if it fails. Deliberate likes, memberships and your posted content remain. Re-enabling does not replay erased history. Verse-specific tracking resets remain separate controls, and content-derived search or safety indexes follow their own purpose and deletion rules.

### AI and other service providers (#p8)

+ Rora uses hosting, database, storage, networking and security services to run the platform. The service uses Supabase-based storage and database components and infrastructure providers. Providers may process information on Rora’s behalf under their terms and applicable safeguards. Their own processing as independent services, such as an account you hold directly with them, is governed by their notices.

+ We use a content delivery network (CDN) to keep temporary copies of publicly accessible media closer to viewers. This can include public user uploads, helping pages load faster and reducing repeated transfers from storage. Media that requires a particular account, membership or other restricted audience uses access checks and is not offered for shared CDN caching.

+ AI-assisted Verse setup sends the brief and relevant setup information you submit to the configured model provider when you request generation. The release uses OpenAI for text setup; Anthropic is also an integrated provider used by earlier workloads. Optional aesthetic image naming, new AI trend discovery and AI analysis of operational incident text are paused. They do not run merely because an older provider configuration enabled them. Existing related records still follow the retention and rights rules in this notice. A change of recipient or processing purpose requires an updated feature explanation and any further notice or choice required by law.

+ Numerical image or text features may be computed by an embedding service, and an enabled image-safety service may assess eligible material. This processing is different from training a general-purpose model. Rora’s content permission does not authorize unrelated general-purpose model training or unrelated advertising use of your work.

+ Provider handling depends on the service, account settings, request type and applicable terms. A request setting that disables storage of an API response is not a guarantee of zero abuse-monitoring retention. We do not promise a special zero-retention arrangement or that every provider uses identical deletion periods. Contact us for information about recipients and safeguards relevant to your request.

+ Optional sign-in, Spotify, calling and GIF or media providers receive information needed for the feature you choose. Embedded or linked third-party services can receive network information directly. Browser controls and disconnecting an integration can limit future use, but may not erase information already held by that provider.

+ We may disclose information when needed to comply with law or a valid legal demand, protect people or enforce lawful rights, with appropriate assessment of scope. If the service is transferred, information may pass to a successor for the service’s stated purposes, with required notice and safeguards. We do not sell personal information for money or operate a third-party targeted-advertising offering in this MVP.

+ The Assemble action explains that your creative description and generated setup drafts go to OpenAI to plan a Verse. The setup name, account details, private conversations and uploaded visuals are not added to the text model input. Details you include in the description are part of that input. This requested setup is separate from optional recommendation learning. Integrated credentials do not establish any special provider retention or model-training arrangement.

### Cookies, browser storage and device choices (#p9)

+ Rora uses session and security cookies to maintain sign-in and protect requests. Browser storage can also preserve interface preferences, navigation state, selected Verse or persona, drafts, recent searches, impression or interaction state and feature caches. Some state is shared across tabs; some lasts until the tab closes, you clear it or the feature replaces it.

+ The public-media CDN copies described in section 8 are separate from cookies and storage on your device. Clearing browser data does not remove a copy held by the CDN; changing access or removing content starts the controlled-copy process described in section 10.

+ Registration form drafts and verification credentials are kept in the open tab’s memory rather than persisted as signup drafts. Opening the signup forms removes the older stored signup-draft keys. This does not remotely erase browser data on a device that never opens Rora again.

+ Not every browser key is an advertising tracker, and not every useful key is strictly necessary. We assess the purpose of optional storage and obtain a choice where law requires it. Rora does not treat agreeing to the Terms or acknowledging this notice as consent to all browser storage.

+ You can inspect or clear cookies and site data through your browser. Doing so may sign you out, clear drafts or reset preferences. It does not automatically delete server records or withdraw every provider permission. Use the relevant account or feature controls and Contact for those requests.

### Retention, deletion and remaining copies (#p10)

+ We keep information for the purpose it serves, taking account of account status, your choices, security needs, legal obligations and the nature of any request or dispute. Retention is not extended simply because storage is available. Expiration of a token or a cache entry is different from deletion of every related record.

+ An audience change updates Rora’s access checks and starts removal of affected CDN copies. A removal request can be saved before controlled-copy cleanup finishes. Failed cache or storage removal stays queued for retry and is not confirmation of completion. Before deleting a stored file, we check for other current uses; remaining access must still follow those uses’ permissions. The recovery period and restricted retention exceptions below continue to apply, separately from copies independently kept by recipients.

+ When an account-deletion request is accepted, it establishes one 30-day recovery deadline. The account’s content is hidden from ordinary Rora access and normal account activity is restricted. Still-owned user-created Verses close and an in-app closure notice is made available to affected members. Rora-made environments continue. A Verse already transferred remains under its new owner, but the departing person’s own content still follows deletion. Information already delivered to someone’s device cannot be recalled by hiding it on Rora.

+ Signing in alone does not cancel deletion. Before the deadline, an authenticated explicit restoration can reactivate the account and eligible still-owned Verses, subject to independent safety restrictions. Restoration cannot reverse a completed transfer. After the deadline, cleanup becomes due and ordinary restoration is unavailable. Scheduled processing and retries can take additional time; the deadline is not a claim that every byte is already erased.

+ Cleanup removes the account and its authored content, relevant files, personal search and taste information and covered queued or derived records. If a required step fails, content stays inaccessible and cleanup retries. We do not mark completion merely because the account row has disappeared. Untransferred Verses remain closed; administrative continuity does not preserve the departing person’s posts, Reader works, Showcase uploads or message bodies.

+ Other members’ contributions are not automatically erased by someone else’s deletion. A content-free structural reference may remain where needed for another person’s conversation. Copies independently retained by recipients, external websites or providers under their own responsibilities cannot always be retrieved by Rora. Search-engine and browser caches may also lag behind a change.

+ Restricted backup, migration, security or legal-evidence copies need separate handling. Any necessary exception must have a defined purpose, restricted access and a review or expiry, and must not be used to rebuild an ordinary profile or reactivate removed content. We do not promise that every independently held or backup copy disappears at exactly 30 days. Contact us for the retention information relevant to your data or request.

+ Account and birthday information: kept while the account is active and, for ordinary deletion, during the 30-day recovery period. After that, it follows the cleanup and narrowly justified exceptions described above. An eligibility review records a private restriction flag, reason, start time and review reference while the issue remains open. A successful correction clears those account review fields; a necessary decision record follows the separate case-retention criteria below. Restriction does not itself erase the account or start an ordinary recovery period.

+ Unfinished registration and sign-in: pending signup tokens last 30 minutes; verification and reset codes last 10 minutes. Expired or consumed records are removed by scheduled maintenance. A session-bound eligibility decision contains a result and, for an eligible birthday, a protected comparison value rather than the date itself. Eligible decisions expire after 30 minutes; a rejection marker expires after 24 hours and cannot be replaced by a different birthday while it is active. Expired decisions are removed by maintenance. These markers resist immediate retries; they are not independent identity verification. Existing-account restrictions persist until reviewed, rather than expiring with a browser session.

+ Published content, conversations and files: retained for the audience and feature you use until removed, your account is deleted or the relevant feature no longer needs them. Their controlled originals and derivatives follow the same removal authority. Another member’s contribution has its own author and retention assessment. An archived Verse is not permission to keep every contribution forever; authors can request removal through Contact when ordinary controls are unavailable.

+ Recommendations: interest profiles and related personal history remain while used for enabled learning, until the relevant reset or account deletion. Disabling personalized serving, pausing learning and resetting information have different effects, explained in the controls section. A pause does not by itself erase earlier records. Account-linked numerical representations remain personal information. Retained records must not be used to undo a reset or republish removed content.

+ Operational and security records: short-lived verification/session records expire as described above; diagnostic categories have separate schedules and security purposes. Some operational tables use 30-, 90-, 180- or 365-day limits, and model-usage accounting has record-specific retention deadlines, generally 400 days. These limits describe different records, not one promise covering every log or backup. A specific incident or legal hold needs its own purpose, restricted access and review date; it does not authorize continued product use.

+ Necessary routine privileged-action security and accountability details are retained for 30 days from recording, with a necessity review at 14 days. Viewing or reviewing a record does not restart those periods. Earlier removal is appropriate when the details are no longer needed. These are our defaults, not a statement that the law requires those exact periods. A record-specific legal requirement or justified preservation hold is assessed separately. New optional portal notes remain paused. Platform staff notes and other privileged-action audit records require a documented safety, accountability, compliance or claims purpose, restricted access, and a purpose-specific expiry or review. Reviewed records can be corrected, redacted or removed; expired records without a justified hold are eligible for bounded cleanup. A hold needs a stated reason and review date and must be explicitly reviewed for release. Unreviewed or changed records remain in the restricted review queue; a generic indefinite retention period is not assumed. Account cleanup cannot treat a detached account identifier as erasure of identifiable text, author details or audit payloads. Any remaining personal information or narrow retention exception needs its own assessment.

+ Earlier daily audience records remain restricted while their continuing purpose, retention and disclosure risk are reviewed. Pausing new measurement does not erase those records or make them anonymous. Genuine measured history is preserved during this review; missing measurements are not invented. A retained identifiable contribution requires an appropriate rights and retention assessment. New protected outputs, if separately approved in future, will have an approved lifetime and controls on small groups and repeated comparisons; this release does not authorize that collection.

+ Support, reporting and legal cases: correspondence is retained while the request is being handled. The operator’s restricted case record can contain references to the correspondence and evidence, original receipt time, category, account reference where relevant, assessment, applicable deadline, action, reply reference and retention review date. It distinguishes an allegation from a finding and a queued action from completed removal. After closure, unnecessary copied content, raw correspondence and verification material must be removed. The minimal closed privacy or rights-request record is retained for 90 days from closure, with a necessity review at 30 days from closure. It records the receipt and closure dates, outcome and restricted references needed to explain the action. Viewing or reviewing it does not restart the clock. A legitimate reopening or change of purpose requires a recorded reason. A specific safety or legal-evidence record needs a documented purpose, expiry and review date; a genuinely applicable longer legal requirement takes precedence for that record. Holds are restricted, reviewed and explicitly released, not renewed indefinitely by default. Mailbox and separate evidence copies require their own minimization and retention actions; expiry of the minimal index does not prove that every mailbox copy was removed. A requested copy of your data is delivered through a restricted route, rather than retained as a permanent public download.

+ Backups and provider copies: controlled backup and migration copies are restricted pending rotation, erasure or a justified hold. Restore procedures must reapply deletion and restrictions before recovered data returns to use. Independent recipients and providers may have different responsibilities and schedules. Ask us for the categories, remaining copies, purpose and applicable review or expiry relevant to your request. A legal erasure request is assessed under applicable law and is not automatically forced to wait through optional account recovery.

+ Encrypted recovery copies of the database, stored files and service configuration are made daily and are currently kept for seven days. They are stored on the same server that runs the service, so they help recover from mistakes and software or data failures but would not survive the loss of that server together with its storage. Each copy is encrypted to a recovery key that is not kept on that server. A restored copy is checked against current deletion and restriction records before it is used, so information you removed is not brought back into service, but the copy itself remains until it expires. Information removed from, or newly encrypted in, the live service can therefore remain in recovery copies for up to that period. The daily account counts described above are aggregate numbers and are kept while they are needed to operate the service.

### Controls, requests and your rights (#p11)

+ Depending on the law that applies, you may have rights to know about processing, access your information, receive a copy or portable data, correct inaccuracies, request deletion, restrict a use, object to processing or withdraw consent. Some rights have exceptions, such as protecting another person or preserving evidence required by law. We will explain an applicable exception rather than treat it as permission for unrelated use.

+ Use available account controls or email rora-contact@rorasocial.com with “Privacy request,” the action you seek and enough information to locate the relevant account or material. You can use this route without an account or while access is restricted. An in-product export is a convenience; it is not a statement that the file contains every processing category.

+ Your request can include personal information in platform staff notes, moderation records, audit targets or action details, as well as objections to audience measurement. A record being internal does not automatically exclude it from access, correction or erasure rights. We assess the information about you and any specific lawful exception, including protecting other people or necessary investigation material; we may redact those parts rather than disclose another person’s information. We do not assume that the earlier audience records are effectively anonymous. Where statistics have actually met that standard, an individual contribution may no longer be identifiable or extractable.

+ Before preparing an access copy, we assess relevant records for your information, necessary corrections, applicable exceptions and information about other people. The assessed delivery copy is restricted and separate from internal evidence; it is not a permanent public download. We arrange an appropriate delivery method and expiry. We may need proportionate identity or representative-authority checks before disclosing or changing information. Do not send identity documents unless we explain why they are needed and arrange an appropriate method. We will respond within the applicable legal time limit and explain any lawful extension, missing information, charge or refusal. Ordinary requests are free unless a permitted exception applies.

+ If you disagree with a response, reply with the reference and ask for reconsideration or an applicable appeal. You may also complain to the relevant privacy regulator or use other available remedies. We will not unlawfully discriminate against you for exercising a right.

+ For an incorrect birthday, contact the operator with the mistake and the correct date. A reviewed correction is distinct from freely changing the date to bypass eligibility. Do not use someone else’s identity to satisfy the age requirement.

### International processing and security (#p12)

+ Rora is operated from the United States. Information can be processed in the United States and other countries used by its infrastructure and service providers. Those countries may have different privacy laws from where you live.

+ Where applicable law requires a safeguard for an international transfer, we must use an available lawful mechanism, such as an applicable adequacy decision or appropriate contractual safeguards, and assess any additional protections needed. Naming a provider or offering the service globally is not itself a transfer mechanism. Contact us for information about the safeguards relevant to your information and how to obtain an available copy.

+ We use access controls, protected connections and operational safeguards appropriate to the service. No internet service can guarantee perfect security. Protect your credentials, use account-security controls and promptly report suspected unauthorized access. Rora assesses incidents and gives legally required notifications.

+ Some stored information is additionally protected with keys that Rora’s servers hold separately from the database. As this protection is rolled out, sign-in session records, account email addresses, birthdays and the text of private messages and conversation previews are stored encrypted, and verification codes and invitation links are stored only in a form that cannot be turned back into the code or link, so a copy of the database alone reveals less. This is not end-to-end encryption: Rora’s systems decrypt the encrypted information when it is needed to provide the service, for example to show you your messages, to send you a sign-in code, or for authorized staff to review a report. It does not cover everything Rora stores: posts and comments shown to their audience, usernames and profile details, attached files, and information about who communicated with whom and when are protected by access controls rather than by this additional protection. It does not replace the access limits, retention limits and audience choices described elsewhere in this notice.

### Age eligibility and younger people (#p13)

+ You must be at least 16 to create or use a Rora account and meet any higher local requirement. Your full birthday is used to apply that rule and is not displayed on your public profile. New use of account birthdays for audience statistics is paused, as described in sections 3, 5 and 10. A valid birthday indicating 16 or older satisfies this minimum-age screen. It is self-declared, not independent age verification or proof that you are an adult. Birthday eligibility is separate from agreeing to the Terms and acknowledging this notice.

+ An existing account with a missing birthday must complete the eligibility step before ordinary use. A missing or invalid date is incomplete information, not a finding that someone is underage. Invalid form entries need correction; an invalid stored date or a self-declared ineligible birthday can require a separate account review. Changing the date does not lift an existing review restriction. The operator investigates underage reports; an allegation alone is not a confirmed finding.

+ If review confirms that a user is under 16, we restrict account access and arrange closure, considering proportionate correction or reconsideration before irreversible deletion where appropriate. Restriction is not itself deletion. Legal reading, privacy/help requests and logout remain available during a restriction. A confirmed mistake can be corrected before cleanup is claimed; after irreversible cleanup starts, we cannot promise restoration and will explain the actual state and available remedies. Known under-13 cases receive prompt, distinct child-privacy handling, including stopping unnecessary collection, use and disclosure and deleting information as required by applicable law; narrowly necessary preservation is assessed separately. Review is not permission for an unnecessary delay or an ordinary 30-day recovery hold. Contact us about an ineligible account, a mistake, or a particular Verse that appears directed at younger children.

+ Rora currently admits users aged 16–17, subject to applicable local requirements. There is no current 13+ option. Admitting younger teens would require a separate readiness review and deliberate product and policy update. A minimum-age rule does not by itself resolve local consent, contract or child-protection obligations. Sexually explicit material is outside this MVP’s permitted scope. Discussion of mature subjects is not automatically explicit content. Any later restricted adult feature requires its own access, discovery, reporting and applicable age-assurance safeguards before it is enabled.

+ Accounts aged 16–17, and accounts without a valid recorded birthday, start with a friends-only profile, private linked identities, restricted unsolicited contact and optional personalization and learning off. Where a wider audience or optional processing is supported, an explicit settings choice is recorded. Turning 18 does not publish information or enable learning automatically. A correction to a younger age reapplies protective settings. Where older inherited settings lack reliable choice evidence, Rora may correct those defaults protectively; you can review the resulting settings.

### Changes, versions and contact (#p14)

+ We may update this notice to explain changes in the service, processing or applicable requirements. We will identify the version and date and provide appropriate notice of material changes before they apply, with a separate choice where required. Previous captured notices and published versions can be found through Legal history with their provenance.

+ Registration and the existing-account gate distinguish Terms agreement from Privacy acknowledgment. Records identify the document versions presented, the action and the time; they do not prove that someone read every word. Historical readers do not record acceptance of a current document.

+ For privacy questions, rights, reports or help, contact naym0ri at rora-contact@rorasocial.com. The operator personally handles these requests. An AI support agent or a support crew is not a current service promise.

### Removed section: Overview (#overview)

### Removed section: Information We Collect (#information-we-collect)

### Removed section: How We Use Information (#how-we-use-information)

### Removed section: How We Share Information (#how-we-share-information)

### Removed section: Third-Party Content and Embedded Media (#third-party-content-and-embedded-media)

### Removed section: Cookies and Similar Technologies (#cookies-and-similar-technologies)

### Removed section: Data Retention (#data-retention)

### Removed section: Security (#security)

### Removed section: Your Choices and Rights (#your-choices-and-rights)

### Removed section: Children's Privacy (#children-s-privacy)

### Removed section: Changes to this Policy (#changes-to-this-policy)

### Removed section: Contact (#contact)

## What the wording deliberately does not say

It does not say "all information is encrypted", "only you can read your messages", "backups are stored off-site", or "deleting your account immediately removes every copy". None of those is true of the delivered system. It also does not call verification codes or invitation links encrypted: they are kept only as keyed or one-way hashes.
