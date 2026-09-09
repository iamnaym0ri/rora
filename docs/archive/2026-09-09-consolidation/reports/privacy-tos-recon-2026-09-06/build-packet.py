"""Build documentation from saved, sanitized observations; never imports the app."""
import json, re, hashlib, collections, datetime
from pathlib import Path

ROOT=Path.cwd()
OUT=Path(__file__).resolve().parent
load=lambda n:json.loads((OUT/n).read_text())
write=lambda n,v:(OUT/n).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
db=load('database-metadata.json')['queries']
start=load('checkpoint-start.json')
discovery=load('source-discovery.json')
shapes=load('source-payload-shapes.json')
evidence=[]
def ev(key,path,needle=None,note='',strength='traced implementation',environment='current working tree'):
 p=ROOT/path
 lines=p.read_text(errors='replace').splitlines() if p.exists() else []
 line=next((i+1 for i,s in enumerate(lines) if needle and needle in s),1)
 if not p.exists():raise ValueError(path)
 e={'id':'E-'+key,'path':path,'line':line,'locator':needle or 'whole file / metadata collection','sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'evidence_strength':strength,'environment':environment,'supports':note}
 evidence.append(e);return e['id']

E={}
specs=[
('brief','docs/parking.md',None,'Scope and read-only boundaries'),
('db',str(OUT.relative_to(ROOT)/'database-metadata.json'),None,'261 relations, columns, policies, FKs, triggers, buckets; no user rows','direct observation','production observation'),
('runtime',str(OUT.relative_to(ROOT)/'runtime-facts.json'),None,'Selected settings, aggregate execution evidence and lifecycle definitions','direct observation','production observation'),
('browser',str(OUT.relative_to(ROOT)/'browser-observations.json'),None,'Fresh anonymous GET-only pages and destination/storage metadata','direct observation','production observation and local runtime'),
('synthetic',str(OUT.relative_to(ROOT)/'synthetic-verification.json'),None,'Pure birthday/session, serializer and metadata manifest checks','direct observation','isolated local synthetic check'),
('platform','docs/reports/product-context/rora-full-platform-truth-packet.md',None,'Discovery/product context, dated report','documented intent','documented checkpoint'),
('infra','docs/reports/infrastructure/post-cutover-closeout-and-certification.md',None,'Sep 3 OVH authority, old managed/WSL copies and backup evidence','documented intent','documented production observation'),
('landingreport','docs/reports/rora-landing-refinement-2026-09-06.md',None,'Concurrent landing state','documented intent','current working tree'),
('birthdayreport','docs/reports/signup-birthday-redesign-2026-09-05.md',None,'DB age migration versus undeployed source changes','documented intent','documented checkpoint'),
('legalreport','docs/reports/legal-reader-navigation-2026-09-05.md',None,'Legal page redesign and navigation','documented intent','current working tree'),
('terms','rora-frontend/src/pages/TermsOfService.jsx',None,'Complete current Terms'),
('privacy','rora-frontend/src/pages/PrivacyPolicy.jsx',None,'Complete current Privacy Policy'),
('versions','backend-logic/roraArch/contracts/legalPolicy.js',None,'Canonical version contract'),
('consent','backend-logic/roraArch/services/legalConsentService.js',None,'Status, timestamps and acceptance persistence'),
('signup','backend-logic/roraArch/services/authOnboardingService.js','signupStart','Email and OAuth onboarding, policy persistence, link/unlink'),
('authmodel','backend-logic/roraArch/models/authOnboardingModel.js',None,'Pending signup, verification and DOB writers'),
('register','rora-frontend/src/pages/Register.jsx','writeRegisterDraft({','Exact draft fields, assent timing and client birthday check'),
('oauthui','rora-frontend/src/pages/RegisterComplete.jsx','writeRegisterCompleteDraft({','OAuth completion draft and checkbox'),
('birthday','backend-logic/roraArch/contracts/birthdayPolicy.js','validateBirthDate','Date validation >=16'),
('birthdayservice','backend-logic/roraArch/services/birthdayService.js','completeBirthday','Authenticated null-only completion'),
('guard','backend-logic/middlewares/requireAuth.js','requireAuth','Identity/moderation gating, no global birthday/assent denial'),
('sessionguard','backend-logic/roraArch/contracts/sessionGuard.js','validateSessionUser','Existence cache, birthday flag, lookup-failure behavior'),
('security','backend-logic/roraArch/services/accountSecurityService.js',None,'Session revocation, password reset/change and email 2FA'),
('passport','backend-logic/passportSetup.js',None,'Google/Discord OAuth scopes and profile normalization'),
('email','backend-logic/roraArch/services/emailSender.js',None,'DB-first sender mode; Resend payload and log fallback'),
('digest','backend-logic/roraArch/services/notificationDigestService.js','sendDigestForUser','Opt-in, counts-only email digest, external schedule'),
('server','backend-logic/server.js','app.use(pinoHttp','Sessions/cookies, request logger, static uploads, workers'),
('logger','backend-logic/shared/logger.js',None,'Pino configuration has no redaction option'),
('waitlist','backend-logic/waitlistRoute.js','router.post','Public waitlist writer, IP-memory rate limiting'),
('landing','rora-landing/src/lib/experienceContent.js',None,'Current destinations and example content'),
('motion','rora-landing/src/hooks/usePageMotion.js',None,'Session-only motion state'),
('identity','backend-logic/roraArch/services/identityService.js',None,'Main identity/profile/login flows'),
('settings','backend-logic/roraArch/services/settingsService.js',None,'Settings writers and controls'),
('profiles','backend-logic/roraArch/contracts/profileFieldPrivacy.js',None,'Per-field audiences and defaults'),
('messages','backend-logic/roraArch/services/messagingService.js','uploadToBucket','Main message auth, raw upload, fallback and object deletion'),
('verse','backend-logic/verseArch/verseService.js','export async function logFeedEvent','Verse content, chat, DM, aesthetic events/search/taste paths'),
('versemodel','backend-logic/verseArch/verseModel.js','cleanupOldImpressions','Read/write queries and retention'),
('upload','backend-logic/shared/mediaUpload.js','uploadToBucket','Default public bucket, raw bytes'),
('multer','backend-logic/middlewares/multer.js',None,'Permitted file types/size envelopes'),
('resource','backend-logic/shared/resourceStorage.js',None,'Private/public buckets, raw originals, URL lifetime'),
('resourceservice','backend-logic/verseArch/resources/verseResourceService.js','createResource','Resource authority, soft deletion and storage metadata'),
('translation','backend-logic/verseArch/translation/translationRoutes.js','applyCreationVisuals','Generation entry, gates and public visual resources'),
('planner','backend-logic/verseArch/translation/core/planner.mjs','describeUserBrief','Prompt construction; text brief; closed output schema'),
('provider','backend-logic/verseArch/translation/core/modelProvider.mjs','imageUrlPart','Invocation facade, naming images and debug conditions'),
('openai','backend-logic/intelligenceArch/adapters/openaiAdapter.mjs','store','OpenAI payload, store=false'),
('anthropic','backend-logic/intelligenceArch/adapters/anthropicAdapter.mjs',None,'Anthropic message/schema payload'),
('intelligence','backend-logic/intelligenceArch/execute.mjs',None,'Provider execution, retries and guards'),
('ledger','backend-logic/intelligenceArch/accounting/ledger.mjs',None,'Per-attempt cost/usage/error ledger'),
('observer','backend-logic/observerArch/contextBuilder.js','buildIntelligenceContext','Bounded operational payload categories'),
('observerredact','backend-logic/observerArch/redaction.js',None,'Credential patterns; no universal personal-text redaction'),
('observerai','backend-logic/observerArch/intelligenceAdapter.js','analyzeInfrastructure','Provider advice without executable output'),
('observerretention','backend-logic/observerArch/config.js',None,'Per-category retention configuration'),
('moderation','backend-logic/moderationArch/moderation/decisionService.js',None,'Automated flags/visibility and reason codes'),
('subjects','backend-logic/moderationArch/moderation/subjectNormalizer.js','normalizeMainDm','Private body/media normalization'),
('mediareview','backend-logic/moderationArch/moderation/asyncMediaReview.js',None,'Media review queue and verdict application'),
('reports','backend-logic/moderationArch/moderation/reportingService.js',None,'Report/evidence submissions'),
('appeals','backend-logic/moderationArch/appeals/appealService.js',None,'Appeal eligibility, review and actions'),
('bugs','backend-logic/moderationArch/bugReport/bugReportService.js',None,'User supplied diagnostics, severity, comments'),
('feedback','backend-logic/moderationArch/feedback/feedbackService.js',None,'Support/feedback, internal and public responses'),
('privsession','backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js',None,'Distinct privileged cookie/auth'),
('privauth','backend-logic/moderationArch/privilege/privilegeAuthService.js',None,'Privileged TOTP and step-up'),
('controlplane','backend-logic/controlPlaneArch/systemRegistry.js',None,'Operational sources, capability inventory and scope'),
('events','backend-logic/roraArch/services/verseEventService.js',None,'Hub event writer and personalization condition'),
('recs','backend-logic/roraArch/models/recommendationV2Model.js',None,'Taste profile/checkpoint persistence and cleanup'),
('daily','backend-logic/scripts/computeDailyStats.js',None,'Daily event co-occurrence aggregation; no user-setting gate'),
('embed','embed-worker/rora_embed_worker.py','check_image_safety','OpenCLIP, remote fetching, Vision SafeSearch and queues'),
('delete','backend-logic/roraArch/services/accountDeletionService.js',None,'Hold, force dormancy, eligibility recheck and purge'),
('deletemodel','backend-logic/roraArch/models/accountDeletionModel.js','purgeUserData','Non-transactional manifest iteration and early reference nulling'),
('manifest','backend-logic/roraArch/contracts/accountDeletion.js','DELETION_MANIFEST','Explicit per-column dispositions, comments are not enforcement'),
('personapurge','backend-logic/scripts/purgeVerseSubaccounts.js','purgeDependents','Persona lifecycle, continuing after per-table errors'),
('authcleanup','backend-logic/roraArch/services/portalOpsService.js','cleanupAuthOnboarding','Expired auth cleanup optional execution'),
('accountcron','backend-logic/scripts/runAccountDeletionSweep.mjs',None,'Suggested, not proved operating schedule'),
('inboxcleanup','backend-logic/scripts/cleanupInboxRetention.js',None,'30/90-day inbox cleanup script'),
('spotify','backend-logic/roraArch/services/spotifyConnectorService.js','SPOTIFY_SCOPES','Optional connector, encrypted tokens and disconnect'),
('calls','backend-logic/roraArch/services/callService.js','isLiveKitConfigured','LiveKit rooms, participants, tokens and readiness gate'),
('giphy','backend-logic/roraArch/services/gifProxyService.js','callGiphy','Giphy search proxy; provider media remains remote'),
('ratelimit','backend-logic/shared/rateLimit.js','rl:','Redis identifier keys and in-memory fallback'),
('realtime','backend-logic/realtimeArch/realtimeTopics.js',None,'Semantic topic authorization'),
('realtimehub','backend-logic/realtimeArch/realtimeHub.js',None,'Connections/fan-out/revalidation'),
('hubresume','rora-frontend/src/blocks/features/channel-hub/contracts/semanticState.js','hubResumeStorageKey','Browser resume scope and memory-only composer drafts'),
('backer','backend-logic/roraArch/services/backerAdsService.js',None,'Backer advertising entitlement'),
]
for row in specs:
 try:E[row[0]]=ev(*row)
 except ValueError: E[row[0]]=None
# Exact filenames can move; resolve missing evidence explicitly rather than inventing a location.
for key,path,needle,note,*rest in specs:
 if E[key] is None:
  candidates=list(ROOT.glob('backend-logic/**/'+Path(path).name))
  if len(candidates)==1:E[key]=ev(key,str(candidates[0].relative_to(ROOT)),needle,note,*rest)
  else:raise ValueError(('Unresolved evidence',key,path,candidates))

flows=[]
def flow(key,title,inputs,trigger,condition,transform,tables,recipients,lifetime,controls,policy,refs,state='active/exposed',coverage='fully traced',extra=''):
 f={'id':'FL-'+key,'name':title,'source_and_trigger':trigger,'input_envelope':inputs,'collection_conditions':condition,'purpose':title,'transformation_and_downstream_use':transform,'table_names':tables.split(),'storage_container_ids':[],'data_element_ids':[],'recipient_ids':['REC-'+x for x in recipients.split()], 'location_and_transfer':'See recipient records. Service topology is documented; contracted regions and provider retention were not verified.','lifetime':lifetime,'retention_rule_ids':[],'user_control_ids':['UC-'+x for x in controls.split()],'policy_connection':policy,'evidence_ids':[E[x] for x in refs.split()],'implementation_state':state,'environment':'current working tree; production only where E-db/E-runtime/E-browser specifically establish it','evidence_strength':'traced implementation','coverage_disposition':coverage,'remaining_copies_or_limits':extra}
 flows.append(f);return f

flow('visitor','Anonymous app, landing and waitlist visits',
'Request IP, user agent, path/query/referrer, response/error metadata; fonts/assets; local sample content and motion setting.',
'Person loads a public host; browser fetches HTML, assets, fonts and app session status.',
'Before login; no form action performed in this audit. Local landing example text stays in React memory; motion persists in session storage.',
'Hosting/CDN serves pages. App initializes API/auth requests. Production Google Fonts requests expose browser network metadata; current local landing fonts are local.',
'','vercel cloudflare railway googlefonts operator','Host/CDN/request log duration unknown; local session motion lasts tab session.','browser','Privacy collection/cookies/third-party media; distinguish passive visits from product event tracking.','browser landing motion server infra')
flow('waitlist','Waitlist and pre-account interest collection',
'Required email; optional name, instagram_handle, reason; creation/status metadata; IP anti-abuse counters.',
'Anonymous POST /waitlist from join.rorasocial.com.',
'3/IP/hour in process memory; validation and disposable-domain checks; no account, DOB or policy acceptance requirement in this endpoint.',
'Normalize email; insert waitlist_signups. Optional text may concern nonusers. Public page asks for early-access notification; no observed bulk marketing-send/unsubscribe implementation.',
'waitlist_signups','railway ovh operator','No row TTL or operating purge established; rate-counter memory prunes each10min after1h.','support','Missing purpose, optional fields, eligibility timing and later contact/use decision.','waitlist browser')
flow('signup','Pending email signup, verification and abandoned/rejected attempts',
'email, password (transient), bcrypt password_hash, signup token/identifier, six-digit code (transient), SHA256 code hash, expires_at, attempts, verified_at, consumed_at; browser draft includes email, verificationCode, signupToken, username/displayName/backerKey/assent state.',
'Email signup start, verify, resend and final profile completion.',
'Server starts pending record before birth-date check or assent. Local redesigned client validates DOB before start; API start accepts credentials alone.5/email/15min and10/IP/15min start limits.',
'Normalize email; bcrypt10; random codes; pending verification; final validation rejects invalid/under16 DOB; successful completion creates account. An age rejection does not eagerly erase prior pending credentials.',
'pending_signups email_verification_codes rora oauth_identities','railway ovh redis resend operator','Pending expiry30min; verification validity10min; expiry does not delete rows. Cleanup script exists, schedule not established; 73 expired pending and107 expired codes observed.','signup browser support','Privacy needs pre-account collection/failed attempts; age eligibility is not proof no child data enters.','signup authmodel register birthday runtime authcleanup',extra='DB/log/provider/browser/migration copies have separate lives; local sender mode log means no email delivered from that selected configuration.')
flow('age','Exact birthday and age eligibility',
'birthDate YYYY-MM-DD -> rora.birth_date SQL date; derived birthdayRequired flag; no exact DOB in normal session projection.',
'Password/OAuth final profile creation, or authenticated existing-user birthday completion.',
'Required by current final schemas; >=16 UTC calendar check, year>=1900, valid date/no future. Existing value cannot be changed through null-only completion.',
'Validate and persist exact date, not just an eligibility boolean. Self-declared, no document/guardian verification. requireAuth refreshes missing-date flag but does not globally reject such requests; frontend provides gate.',
'rora session','railway ovh operator','Account lifecycle and backups; exact-date correction requires support/implementation.','birthday accountdelete support','Local Privacy discloses DOB; production Privacy still old. Terms16/guardian wording must be reconciled with partial rollout and no guardian workflow.','birthday birthdayservice sessionguard guard register oauthui synthetic birthdayreport',extra='Live schema proves birth_date exists, not deployment of current birthday enforcement. No actual dates were queried.')
flow('oauth','Google/Discord OAuth and account links',
'Provider ID, email/verification, names/display name/avatar; provider and intent/state/trace; Discord connections only when granted; transient authorization code/access token; pending signup fields.',
'User selects provider login/signup/link then provider callback.',
'Google profile/email, Discord identify/email; connections scope for optional link snapshot. Existing-account/link safeguards and verified-email checks apply. Completion requires local birthday/assent schemas.',
'Normalize provider claims; persist oauth_identities/connector profile snapshots, establish pending or account session; transient tokens not equivalent to retained Spotify credentials.',
'oauth_identities pending_signups user_connectors user_profiles session','googleoauth discord railway ovh operator','Identity links until unlink/account purge; pending expiry separate; provider independently retains account/activity.','oauth sessions browser accountdelete','Provider categories, imported data, linkability and unlink limitations need detail.','passport signup authmodel oauthui',coverage='partly traced',extra='Source scopes traced; live provider app configuration and granted consents not inspected.')
flow('session','Login, session/device security, password reset and 2FA',
'Credential input; sid and JSON session (user id/email/username and auth flags), expiry; coarse browser/platform and network prefix; security code hash/attempt/expiry; XSRF token; IP/email keyed rate counters.',
'Login/logout, reset request/confirmation, password change, email 2FA, session list/revocation.',
'Reset response avoids account enumeration; password change requires current secret; own-session identity checks. Cookies and privileged cookies have distinct authorities.',
'bcrypt compare/hash; SHA256 verification codes; session validation/rotation/revoke. PostgreSQL session expiry30days rolling, pruner15min; session descriptor coarsens IP, while request logging can still retain full IP/headers.',
'session email_verification_codes rora rora_main_settings','railway ovh redis resend operator','Codes10min validation; other auth expiry rules field-specific. Sessions prune expiry; reset/2FA codes require cleanup.','sessions security accountdelete browser','Security/session/cookie disclosure; no encryption-at-rest or E2EE claim follows from hashing passwords.','server security sessionguard ratelimit email')
flow('profile','Main identity, Verse personas and social graph',
'Account id/email/name; profiledata images/bio/display name; persona user_id/versetype/settings/slot and lifecycle; friendships/blocks/restricts; audience allowlist IDs.',
'Register/edit profile, create persona, friend/block/restrict or display a profile.',
'Persona remains linked to account internally. Profile field settings and relationship-specific projection gates apply; owner/member role differs from platform access.',
'Project visible fields; main profile public default. Saved/friends-list default friends, linked accounts default public, connector activity self; public count fields; activity supports public/friends/specific/self.',
'rora user_profiles verse_sub_accounts rora_main_settings verse_user_settings friends user_blocks friend_content_seen','ovh railway public members operator','Until edited, removed, deactivated or account purge; caches, history, notifications and another person’s copies can remain.','profile block persona accountdelete','Explain personas versus anonymity, audience defaults, social links and nonuser mentions.','identity profiles settings verse')
flow('presence','Presence, activity, notifications and email digests',
'User/subaccount IDs, connection/last-seen timestamps, activities/actor/target IDs, notifications payload/deep links/read state; digest groups/counts.',
'Presence heartbeats, friendship/content/community actions, unread state and optional digest schedule.',
'Presence and activity audiences/settings; notification emission gates; digest enabled must be true, frequency and lastSentAt checked.',
'Create person-linked events, recipient inbox rows and realtime invalidations; digest reads event_type/created_at counts up to500, not raw message bodies.',
'user_presence friend_activity_events user_verse_activity_events verse_activity_events connector_activity inbox_events notifications message_unread_signals verse_chat_presence verse_presence_traces','ovh railway redis members resend operator','Unread doorbells30days daily runtime success; inbox script30days dismissed/archived and90days all; activity scripts distinct suggested TTLs. Digest schedule not proven.','notifications profile block accountdelete','Usage/activity and email details missing; turning off an email does not erase source activity.','digest server verse settings runtime',extra='Presence should not be described as exact location or durable location tracking.')
flow('maincontent','Main posts, comments, shares, likes and saved items',
'Text, arbitrary user content envelope, files/GIFs, hashtags/mentions, author id, visibility, timestamps, reply/share/like/view relations, saves and boards.',
'Publish/edit/view/react/save/delete Main content.',
'Authenticated writers; visibility/profile/block/moderation projection gates; public can reach explicitly public surfaces.',
'Store plaintext text and media references; normalize moderation subjects; emit notifications/realtime; likes/views/saves also feed recommendation mechanisms.',
'rora_posts rora_comments rora_post_likes rora_post_shares rora_post_views saved_content verse_boards verse_board_items','ovh railway public members operator','Content deletion/soft flags and account manifest differ; attachments/moderation/saved metadata/history can outlive source row.','content profile block accountdelete','Content license, audiences, replies/reshare, nonuser subjects, retained copies and responsibility for rights.','identity verse subjects upload')
flow('mainmsg','Private Main conversations and groups',
'main_messages.body, sender_id/thread_id/reply/edit timestamps, attachments name/type/size/url/storageProvider/storageBucket/storageObjectKey, meta/GIF data; membership/unread/notification IDs.',
'Member starts/sends/edits/removes message or closes/leaves group thread.',
'Thread membership, blocks and DM policy gate API reads/writes; close/hide is not erase. Group membership loss prevents subsequent authorized reads, not copies already obtained.',
'Store plaintext messages. Fire-and-forget moderation receives body and media. Main attachment uploader writes raw bytes to default public rora-media; fallback writes publicly served uploads/main-messages files without a production-only prohibition.',
'main_messages main_message_threads main_message_participants message_unread_signals inbox_events moderation_subject_state moderation_media_jobs','ovh railway members operator vision cloudflare','Owned-message/thread cleanup attempts referenced object deletion; account manifest deletes rows without this object helper; other recipients/local/provider/log copies separate.','messages block content accountdelete','Critical access discrepancy for attachments; describe actual automated/staff processing, no E2EE promise.','messages upload server subjects mediareview db',extra='A public URL does not become member-authorized because its string was initially returned only to a member. No real attachment was fetched.')
flow('versemsg','Verse chat, DMs, Channel Hub and private attachments',
'Persona/account IDs, room/channel/thread, text/replies/reactions/pins/reads; files plus staged object key, receipt, size/hash/MIME and ownership IDs.',
'Join/chat/send/upload, request channel access, approve/deny member, delete message; legacy Verse DMs remain.',
'Verse membership and channel policies/public vs member/private channels; member moderation authority is scoped. Channel Hub attachment bucket private and domain content route reauthorizes.',
'Store plaintext messages and relations, moderation/notifications/realtime. Attachment staging receipts tie bytes to authorized send; cleanup worker has claim, retry and authorization checks.',
'verse_chat_messages verse_chat_rooms verse_chat_room_members verse_chat_channels verse_chat_memberships verse_chat_channel_reads verse_channel_access_requests verse_channel_pins dm_messages dm_threads dm_members channel_hub_attachment_stages channel_hub_send_receipts channel_hub_message_attachments','ovh railway members owners operator vision','Private short signed URLs: default120sec clamp30..300; staged/failed cleanup workflow. Row lifecycles and byte lifecycle differ; live cleanup cadence not independently proved.','messages block content persona accountdelete','Distinguish scoped owners/moderators from platform staff; members may retain received copies.','verse subjects mediareview resource realtime',extra='Access revocation prevents future authorized fetches; does not recall downloads. Legacy dm_* remains in primary and migration schemas.')
flow('creation','Create a Verse with a text brief and images',
'name,slug,privacy,description; heroImage/backgroundImage/searchImage and crop position; actor id; AI plan recipe/structure/framing/overrides; resources/config/ledger IDs.',
'Authenticated multipart /verses/generate.',
'10/user/hour, input schema, slug availability and identity text moderation before model calls; current three recipes Channel Hub/Reader/Showcase.',
'Planner sends bounded text description and fixed choice-space/schema to current routed OpenAI roles. Validated plan provisions Verse/config and owner identity/scaffold. Images are applied afterward as public resources even if Verse privacy is restricted; they are not planner image inputs in this path.',
'verses verse_recipe_instances verse_configs verse_config_revisions verse_resources verse_resource_links verse_sub_accounts intelligence_runs intelligence_calls intelligence_call_valuations','ovh railway openai cloudflare public operator','Config/revisions/resources/ledgers persist; failed apply/seed can trigger discard, not demonstrated full byte purge.','verseowner content accountdelete','AI input/output use, image publicity, ownership and generated scaffolding, availability/error behavior.','translation planner provider runtime resourceservice ledger',extra='No paid call or publishing performed. Provider account retention/training unverified. Identity text moderation is evidenced; universal image moderation at creation is not established.')
flow('publishing','Reader/Showcase works and public profile publications',
'Typed rora_posts.metadata.reader/showcase fields, title/body/statement, medium/year/credits/series/cover resource, tags/visibility, curator author IDs; publications/comments/likes/shares.',
'Owner authors/curates/publishes works, member comments/interacts, public reads/share links.',
'Recipe owner authority for authoring/curation. Public read requires both public Verse and public work; direct resource authority evaluated separately.',
'Store authored content, cover resources and publication projections; moderation suppression affects returned content. Reader/Showcase are current creatable; old recipes retain tables/instances.',
'rora_posts profile_verse_publications profile_verse_comments profile_verse_likes profile_verse_shares verse_resources','ovh railway public members owners operator','Work soft/hard removal and Verse lifecycle separate from byte deletion and user snapshots/shares.','content verseowner accountdelete','Verse owner does not acquire every member’s copyright/data rights. Publication licenses, attribution and republication require owner/legal decisions.','verse resourceservice translation db')
flow('ownership','Verse access, invitations/referrals and owner lifecycle',
'Owner/member/subaccount IDs, public/unlisted/invite-only visibility, invite/referral token/expiry/use count, join request text/status/decision actor, transfer/dormancy/config/audit history.',
'Invite/share/referral conversion/join/leave/remove, ownership transfer, archive/restore/reroll/discard.',
'Capability and membership gates; unlisted means discovery restriction, not necessarily confidentiality. Invite-only content has membership checks; public discovery/media may retain separate surfaces.',
'Record memberships, conversion attribution and decisions; owner manages community/config/invites/moderation, transfer requires explicit recipient workflow. Archive/dormancy hide/freeze but retain data.',
'verses verse_memberships verse_invites verse_join_requests verse_referrals verse_referral_conversions verse_ownership_transfer_requests verse_dormancy_records verse_owner_audit_events verse_audit_events verse_setup_tasks','ovh railway members owners operator','Leaving/deactivation not full account or content erasure. Deleted owner can leave dormant ownerless Verse in force path. Referral/transfer/audit TTL not established.','verseowner persona accountdelete block','Terms need distinct community authority, owner continuity, removal/transfer and shutdown rules; invitees/nonusers may be represented.','verse delete runtime',coverage='partly traced',extra='Exact invitation/referral field limits remain in source shapes/columns; no production invite or membership exercise performed.')
flow('media','Object media, resource delivery, originals and CDN caches',
'Raw file bytes (including embedded metadata), original filename/MIME/size/hash/dimensions, object keys, resource title/description/metadata, public/signed/domain references and crop coordinates.',
'Upload content/profile/resources; retrieve/download/import/display a media reference.',
'Multer permitted MIME/size differs by route;3 bucket metadata observed. Public references stateless signed pointers are not expiring private authorization; private content route checks authority.',
'Storage writes raw buffer; dimension/crop presentation does not establish EXIF stripping. Some frontend crop/export paths can reencode specific avatars; no universal original sanitizer. Media gateway/CDN proxies known object references; external URLs can still fetch directly.',
'verse_resources verse_resource_links storage.objects','ovh railway cloudflare public members operator','Public bytes/CDN/browser downloads can outlive row visibility; resource deletion helper exists but soft resource deletion does not establish its invocation. Private resource sign default120sec clamp30..600.','content profile verseowner accountdelete','Explain originals, public file scope, no universal metadata removal or recall guarantee.','upload multer resource resourceservice messages db infra',extra='No actual file bodies or object names were listed. Physical replica/snapshot retention outside repo.')
flow('hubsignals','Main Verse recommendation event collection and V2 taste profiles',
'event_type impression/click/enter/join/dismiss/undismiss/like/unlike/dwell/return; user_id/verse_id/time; context passthrough; candidateId/verseInstance/recommendationTraits; stats/tag weights/taste profiles/checkpoints.',
'Client exposure/action event; joins/leaves; background daily statistics and ranked discovery.',
'allowPersonalization false prevents selected personalized writes/trait enrichment, not insertion of raw user-linked hub event. V2 taste/co-occurrence/use* switches gate distinct writes/reads.',
'Enrich context with recommendation traits; aggregate counts/co-occurrence and weighted tags; derive rank/explanations/taste projections. Trait snapshot can survive source Verse removal. Daily co-occurrence script reads raw histories without user-setting lookup.',
'verse_hub_events verse_user_verse_stats verse_user_tag_weights verse_user_taste_profiles verse_user_taste_checkpoints verse_global_stats_daily verse_pair_stats_daily verse_dismissed_suggestions verse_likes','ovh railway redis operator','Raw hub event TTL not established. Checkpoint retain_until730days and daily cleanup runtime success. Opt-out deletes selected taste projections/checkpoints and invalidates cache, not all raw events.','recommendations accountdelete','Policy profiling/derived interests/choice granularity missing; not anonymous merely because a later count is aggregate.','events recs daily settings runtime',extra='Background computations can reuse retained histories. Confirm desired collection versus use semantics before policy promises.')
flow('aesthetic','Aesthetic events, searches, taste vectors and tracker labels',
'Feed impression/view/click/open/dwell/like/comment/save/search events; user/subaccount IDs; query,seedText,seedTags;512dim taste_emb/keywords, tracker core/lately/evolution/distinctiveness/population comparisons; timestamps/timezone/resetAt.',
'Browse/interact/search in aesthetics; refresh tracker; disable tracking/save-search-history or reset taste.',
'Separate controls have separate consumers. taste.tracking gates selected tracker recent-event reads; logFeedEvent/applyTasteSignalFromPostInteraction still update profiles. discovery.saveSearchHistory false omits named history row but searchSubmit still logs query in feed meta and updates taste.',
'Combine post/seed features and signals into linked semantic taste profiles; infer aesthetic labels and rank content. resetAt bounds selected calculations, not historical deletion or necessarily all existing-vector use.',
'verse_feed_events verse_feed_impressions verse_search_history verse_feed_user_profiles verse_tracker_snapshots verse_user_settings verse_sub_accounts verse_classification_tripwire verse_feed_score_tripwire verse_explore_engagement_tripwire verse_taste_update_tripwire verse_tracker_tripwire','ovh railway embed operator','Impressions30days cleanup; tripwires60days weekly configured; raw feed event/search/vector/snapshot duration not generally enforced.','aesthetic search accountdelete','High priority choice mismatch and missing inferred data disclosure. Sensitive interests may be revealed by content/labels; no demonstrated sensitive-category classifier or biometric identification.','verse versemodel embed server',extra='No claim that every switch is broken: current tracker read gates exist. Specific independent writers and query copies are the discrepancy.')
flow('signals','Self-Verse signal and feature foundations; retained legacy recipes',
'viewer/account/subaccount, role, event/target types/IDs, weight/value/dwell/duration/session; allowlisted meta lane/tag/promptKey/mediaType/source; target vectors, stats, cluster IDs and interest profile.',
'Supported generic interactions from current/legacy recipe machinery; queue/feature workers; retained historical recipe records.',
'Rollout and recipe gates differ. Discovery Loop is default-off in examined source; existing instances and data are not absent. Report safety signals do not update taste; hide can contribute negative taste.',
'Normalize target identity; derive features, counters/weighted interest profiles; cluster media; maintain queue retries. Legacy Hearth/Open Hours/Atlas/Discovery Loop have prompts/responses/streaks/runs and schedules.',
'self_verse_signal_events self_verse_target_feature_jobs self_verse_target_features self_verse_interest_profiles self_verse_target_signal_stats self_verse_media_clusters verse_hearth_drops verse_hearth_pins verse_open_hours_featured_responses verse_open_hours_streaks verse_prompt_responses verse_prompt_response_reactions verse_prompts verse_cadences verse_cadence_runs verse_ambient_state','ovh railway embed operator','Job/feature retention varies; no universal TTL established. Source removal handlers/cascades exist but delayed job races were not exercised.','aesthetic content persona accountdelete','Include retained legacy data and recommendation foundations without calling every stored recipe newly available.','verse embed db runtime',state='legacy with retained data; active and foundation paths distinguished in narrative',coverage='partly traced')
flow('embedding','Embedding worker inference and feature queues',
'Post/seed image URLs, images fetched as bytes, caption/tags/text; linked post/seed/job/persona IDs,512dim L2normalized vectors, safety output/error and worker telemetry.',
'Content ingestion queues, text/image embedding endpoint, scheduled embed processing and stale-job retry.',
'Worker/service auth and configured origins; local OpenCLIP ViT-B-32 pretrained laion2b_s34b_b79k model. Railway worker hosting still means external infrastructure processing.',
'Fetch URLs then infer embeddings; upsert post/seed feature stores and profile consumers. Optional Google Vision SafeSearch sends imageUri. Vision failure returns empty result in embed path; explicit media-review path handles skips/retries separately.',
'verse_embedding_jobs verse_seed_embedding_jobs verse_feed_post_features verse_seed_asset_features verse_aesthetics_seed verse_seed_assets moderation_subject_state platform_process_runs','embed railway ovh vision remotecontent operator','Job completion is not byte/vector erasure; feature lifespan tracks source handling imperfectly; worker execution success observed, provider key not verified in deployed worker.','content aesthetic accountdelete','Inference versus training distinction; remote image fetch and safety provider disclosure; no actual fine-tune/training loop found.','embed runtime mediareview',extra='Do not describe hosted embeddings as on-device or anonymous. Actual Vision activation requires worker provider setting confirmation.')
flow('seed','Imported seed assets, Pexels/Openverse and emergent aesthetic naming',
'Source platform/id/URL/photographer/license/attribution metadata, caption/tags/images, moderation/dedupe/embedding; cluster representative/sample_sources captions and identifiers, naming outputs/centroids.',
'Operator/worker imports licensed seed material; builder discovers clusters and requests aesthetic name/label.',
'Pexels established source/import history; Openverse adapter presence is capability, not proved active provider account. Naming uses routed OpenAI fast; confirmed historical/current ledger successes.',
'Fetch/source metadata; embed and cluster feature sources; send representative image URLs and bounded captions plus nearby canonical labels to model facade; validate name/subtitle/tags and persist seed records.',
'verse_seed_assets verse_seed_asset_features verse_seed_asset_events verse_seed_fetch_state verse_seed_embedding_jobs verse_aesthetics_seed verse_aesthetic_builder_runs verse_builder_feature_sources verse_canonical_similarity_snapshots verse_resource_import_runs intelligence_runs intelligence_calls','pexels openverse remotecontent openai embed ovh railway operator','Imported bytes/attribution/derived labels and sample metadata retained; licensing/deletion/backup lifecycle needs operator policy.','content support accountdelete','Third-party content rights and AI naming input/derived labels; do not promise only public user content reaches naming without source-view eligibility verification.','provider embed runtime db',coverage='partly traced',extra='Source eligibility across the builder feature view and every import command is an explicit remaining lineage gap. No user image/caption retrieved.')
flow('moderation','Reports, automated moderation, human decisions and appeals',
'Subject type/id/author linkage, text/media payload, metadata_snapshot; reporter id/reason/details/evidence; scores/reasons/policy version/visibility state; sanctions, notes, appeal statement/events.',
'Content/profile write hooks; user report; classifier/media review; owner/platform review and appeal submission.',
'Auth/rate/subject access gates; platform roles and Verse owner scopes differ. Private DMs are normalizable by platform moderation. Some bans not appeal-eligible in requireAuth response; appeal rules not universally available.',
'Local patterns and active policy evaluate text; Vision optional for images; decisions can flag/quarantine/remove and affect read filters; reviewers can restore/override. Automated Verse review reads scoped content, emits reports; infrastructure Observer is separate.',
'content_reports moderation_subject_state moderation_events moderation_media_jobs moderation_policy_versions verse_moderation_reports verse_moderation_actions user_case_notes appeal_submissions appeal_events','ovh railway owners operator vision','Account manifest nulls selected actor/reporter references; text/subject IDs/JSON/audit and appealed evidence can remain. No general moderation retention limit established.','report appeal block accountdelete','Meaningful automated moderation and human access details, reports about nonusers, complaints/appeal limits, retention exceptions.','subjects reports moderation appeals mediareview guard',extra='Policy/classifier presence does not establish complete detection or perfect security. No report or enforcement action was submitted.')
flow('support','Bug reports, feedback and scoped owner support grants',
'title/description/category/severity, page/environment/browser/context/attachments where supplied; reporter/assignee IDs; comments/internal notes; support purpose, capability set, expiry/revocation/access events.',
'User sends bug/feedback; Verse owner requests or approves scoped support access; staff reviews/responds.',
'Staff tier/scope checks; owner grant purpose>=12 chars and bounded1hour..7days. Grant adapters offer selected summary/config/resource metadata/binding-state reads, not a universal private-message entitlement.',
'Classify/routable support cases, track statuses and responses; config metadata can itself contain authored text. Platform service-role/host operators remain technically privileged independently of owner-facing grant UI.',
'bug_reports bug_report_comments bug_report_events feedback_submissions feedback_responses verse_support_requests verse_support_request_capabilities verse_support_grants verse_support_grant_capabilities verse_support_access_events rora_support_service_policies','ovh railway operator owners','No blanket TTL; internal notes/attachments and mailbox copies need manual retention inventory. Grant expiry stops authorized future reads, not prior staff copies.','support supportgrant accountdelete','Support/rights distinction, nonuser details, staff access and retention disclosure.','bugs feedback controlplane db',coverage='partly traced',extra='Manual mailbox downloads, recipient staff roster and export practices outside repo.')
flow('observer','Operational telemetry, Observer diagnosis and AI advice',
'System/source/run IDs, state/timings/counts/error reason/fingerprint, anomaly history/dependencies, redacted observations/correlation, allowed operation IDs; client error route/stack/component/browser envelope; analyses/recommendations/reports.',
'Request/client error reporting, worker completion, probes/rollups and Observer scheduled diagnosis.',
'Privileged read/scope routes; bounded context. Claimed versePrivateContentIncluded:false in context describes construction intent, not a universal no-personal-data sanitizer.',
'Collect structured evidence; redact credential keys/patterns, truncate; send tier-specific context to Anthropic current routes. Strings/IDs/reasons may still identify people or contain accidental personal text. Output is nonexecutable advice; independent control-plane authority/step-up governs operations.',
'platform_observations platform_observer_runs platform_observer_reports platform_observer_state platform_analyses platform_anomalies platform_recommendations platform_client_errors platform_process_runs platform_probe_observations platform_heartbeats platform_incidents platform_incident_events verse_operational_events verse_operational_rollups','ovh railway anthropic operator','Observer configs30d observations,90d runs,180d analyses/reports,365d anomaly/recommendation; cleanup machinery exists, exact per-table running enforcement not all measured. Hosting logs separate.','support accountdelete','Missing operational AI and diagnostic transfer/retention disclosures; no direct chat-history feed found in this context builder.','observer observerredact observerai observerretention runtime server',extra='Provider output guard cannot ensure prompt contains no personal data. Provider regions/retention/training options unknown.')
flow('aicost','AI routing, retries, evaluations and accounting',
'Invocation workload/callRole/instructions/content/schema/budget; provider/model/revision; request attempt, run/user/Verse IDs where supplied, usage/cache/reasoning tokens/timing/status/error/cost valuation and retain_until.',
'Any translation/naming/Observer call; operator pricing/routing activation; explicit evaluation scripts.',
'DB routing selects provider per role; missing route/provider refuses. Bounded retries remain within resolved execution policy; no unobserved cross-provider fallback is assumed.',
'OpenAI Responses request sets store=false; Anthropic Messages adapter; optional identifiers only if supplied. Ledger records usage not full raw prompts as accounting fields; facade can debug-log prompts under explicit opt-in. Evals/corpora are operational artifacts and not evidence of model weight training.',
'intelligence_runs intelligence_calls intelligence_call_valuations intelligence_accounting_gaps intelligence_pricing_rates intelligence_pricing_revisions intelligence_routing_revisions intelligence_routing_rules','openai anthropic ovh railway operator','retain_until present;0 expired calls observed, not proof of purge because deployment recent. Billing/eval/provider retention separate and unverified.','verseowner support accountdelete','AI vendors, purposes and accounting; store=false does not establish no-training or zero provider retention.','intelligence ledger openai anthropic provider runtime',extra='No paid calls were triggered; actual destinations established using aggregate ledger groups only.')
flow('connectors','Optional Spotify and linked external activity',
'Spotify account/display/profile snapshot, current/recent track/activity; scopes, AES256GCM access_token_enc/refresh_token_enc/expires_at/status; transient plaintext OAuth token.',
'User authorizes connector; backend fetch/refresh/poll; unlink/disconnect.',
'Spotify client/secret/key configuration required; scopes user-read-currently-playing user-read-recently-played. Local backend env has no Spotify config; deployed activation unknown.',
'Store encrypted tokens; fetch me/activity; project according to profile/activity privacy. Disconnect clears token fields/status but does not establish provider-side revocation or erasure of historical connector_activity.',
'user_connectors connector_activity user_profiles','spotify discord railway ovh operator members','Tokens until disconnect/expiry-refresh/account purge; historical activity separate; provider lifetime independent.','oauth profile accountdelete','Optional scopes, listening interests, visibility, token handling and disconnect limitations.','spotify passport profiles synthetic',state='configured capability; deployed enablement unknown',coverage='partly traced')
flow('calls','Voice/video LiveKit capability and signaling records',
'scope, thread/session/participant user or persona IDs, deterministic room name, join token/grants, call state/events/webhook IDs and timing; audio/video/network metadata if provider joined.',
'Authorized thread participant creates/joins/ends call; provider webhook reconciles state.',
'LIVEKIT_URL/key/secret all required; readiness gate prevents unconfigured call start. Local env absent; live provider account/host not inspected.',
'Backend issues room token; provider carries media; DB call_events/participants/sessions persist. No recording/transcription pipeline found in inspected call service/UI paths.',
'call_sessions call_participants call_events call_webhook_events','livekit railway ovh members operator','Call end attempts room delete; failure logged; record retention and provider media/signaling retention unknown.','messages sessions accountdelete','Terms already mentions calls; identify release state, connection data, consent/recording decisions, no E2EE assertion.','calls synthetic',state='foundation/capability; deployed enablement unknown',coverage='partly traced')
flow('external','GIF search, remote images and external links',
'Search query/lang/rating/limit/offset, API key server-side; selected GIF id/title/URLs/dimensions/provider; browser IP/referrer when media loads or external link followed.',
'Authenticated GIF picker/search; import/select remote image; link/preview/display.',
'Actual API proxy supports Giphy; tenor is accepted in selected GIF metadata but that is not a proven active search integration. Optional provider credentials required.',
'Backend caches search results and supplies normalized media URLs. Browser fetches remote GIF/content provider/CDN; proxy search does not proxy every media byte.',
'rora_posts main_messages dm_messages verse_chat_messages','giphy remotecontent railway public members operator','In-process GIF cache TTL/cap; stored selected URL metadata follows content lifecycle; provider logs independent.','content browser support','Existing remote-media caveat is directionally supported; enumerate actual destinations and choice conditions.','giphy browser upload',extra='No support for blanket no-third-party-tracking claim. Links to social sites are user-triggered navigation, not proof embedded advertising.')
flow('admin','Privileged staff, control-plane operations and audit/export',
'Staff account/password hash/TOTP, hashed session and CSRF/step-up proofs; tier/actions/scopes/reasons/intent/run/verification/evidence payload; audit timestamps/network metadata; exported report/case data where authorized.',
'Staff login/review/action, scoped operation preview/approval/execution, operational diagnostics/export.',
'Distinct privileged session cookie8h, HttpOnly/Secure/SameSite strict; TOTP/step-up and root/admin/support capability checks. Backend service role bypasses ordinary database RLS within authority of application/operator.',
'Record immutable-style event/intent/run histories, tier safety constraints and verified operations. Observer advice has no direct mutation authority; automation has its own bounded policies/bindings.',
'privileged_accounts privileged_sessions privilege_audit_log privileged_execution_intents privileged_ops_runs automation_policies automation_policy_conditions automation_policy_decisions automation_runtime_state platform_emergency_state verse_platform_containment verse_platform_containment_events verse_service_bindings verse_service_taps verse_service_results event_consumer_cursors agent_docs','ovh railway operator','Privileged session8h and step-up5min; audit/run/case exports/local downloads retention unknown. Do not infer anonymization from hash or revoked session.', 'support','Security claims require staff/offline procedures; separate technical privileges from vendor legal roles.','privsession privauth controlplane observerai',coverage='partly traced',extra='No hidden administrative URL or staff identifier included; no privileged action executed.')
flow('deletion','Account request, hold, cancellation, purge and residual copies',
'Authenticated user ID, deletion reason/additional_info, plan_snapshot/owned-Verse descriptors, request network prefix, hold/eligible/purge status, dormancy/audit/feedback notifications.',
'User requests deletion, cancels during hold, operator/scheduled sweep processes due request.',
'30day hold. Ordinary active owned Verse with other active members blocks; force path creates dormancy, later ownerless communities. Eligibility rechecked before normal purge.',
'Notify and revoke other sessions best effort; null selected references then per-column deletes; any error prevents final rora deletion but earlier operations remain. Live trigger deletes more dependents; force finalizer removes publications and retains ownerless dormant Verse. Runtime does not call manifest-coverage assertion despite contract comment.',
'account_deletion_requests account_deactivation_requests verse_dormancy_records rora session feedback_submissions','ovh railway operator members','Scheduler not proven.9 direct FK columns missing explicit manifest classification; not proof9 leaks because FK actions exist. Nulled JSON/text/subject IDs, buckets/local files, Redis, provider/log/backup/migration copies outside complete proven purge.','accountdelete support','Self-service exists (manual-only policy stale) but no complete erasure promise justified; wider rights requests need separate procedure.','delete deletemodel manifest runtime db synthetic accountcron',extra='Early nulling account_deletion_requests.user_id can lose retry linkage if a later table operation fails; requires isolated failure-path engineering verification. No actual deletion performed.')
flow('personadelete','Persona, content and Verse removal/restore',
'subaccount deactivated_at/purge_after/purged_at/profile settings; content delete/visibility markers; Verse archive/discard/dormancy/config revisions; authored and interaction dependencies.',
'Deactivate persona, leave/remove membership, delete work/message/resource, archive/discard/reroll or restore Verse.',
'Owner/user capability, target authority and lifecycle stage checked; these actions have distinct scopes and reversible holds.',
'Persona sweep batches dependent deletes then scrubs profile/tombstones; it logs and continues on some per-table errors. Resource soft-delete can preserve bytes; Main message delete has explicit attachment removal helper. Derived features/queues/saves need target-specific cleanup.',
'verse_sub_accounts verses verse_resources rora_posts verse_memberships','ovh railway operator members','Persona due-date script scheduling not proven. Restore can resurface retained data; restored backups can reintroduce erased data without a reconciliation procedure.','persona content verseowner accountdelete','Terms and exit notices must distinguish hide/leave/archive/erase; no universal cascade proof.','personapurge verse resourceservice messages runtime',coverage='partly traced')
flow('commercial','Backer privileges, reservations and commercial foundations',
'Backer claim code/hash/redemption/issued_by/time/user entitlement; backer badge/ad preference; requested/reserved username/email/reason/status; referral conversion IDs.',
'Redeem authorized backer code, change ad preference, request/review username reservation.',
'Backer entitlement capped in contract; claimed permanent ad-toggle privilege. No working checkout/payment processor/subscription billing or ad network SDK found in searched runtime roots.',
'Validate claim/uniqueness/entitlement, record status and settings; operational code generation/reservations distinct from payment collection. No evidence supports permanent platform pricing promise.',
'backer_claim_codes username_reservations username_reservation_requests verse_referrals verse_referral_conversions','ovh railway operator','No definite code/reservation/business-record TTL established; credentials/codes treated as confidential claim material.','profile support accountdelete','Backer entitlement promises, eligibility/reservations, promotions/referrals and future commercialization require owner decisions; no invented refund commitment.','backer signup db',coverage='partly traced')
flow('infrastructure','Data-plane hosting, Redis, logs, backups and residual migration systems',
'Relational rows/objects; service credentials in protected env/vault (metadata only inspected), request/log envelopes, queue/cache keys, copied SQL/storage exports, backups and old projects.',
'Any API/worker/database operation, fan-out/rate-limit, operational monitoring/deployment/backup/import/export.',
'OVH self-hosted Supabase stack is documented current authority; Railway processes/workers; private Tailscale transport and media bridge; Vercel frontends/Cloudflare public media.',
'Postgres/RLS with service-role application access; Storage; Redis rl:* keys can include raw email/IP/user/session and TTLs, plus cached ranking/invalidation/pubsub; host/collector telemetry. Self-hosted is infrastructure processing, not anonymity.',
'system_settings verse_settings verse_configs verse_metadata','ovh railway redis cloudflare vercel tailscale operator oldsupabase','16 migration_backup tables with nonzero estimated row counts; old managed retained divergent data and stopped WSL volumes, verified dated backups. Current deletion does not demonstrably reach those copies.','support accountdelete browser','Locations, hosting recipients, security/backup limits and manual retention policy required.','infra db runtime server logger ratelimit',coverage='partly traced',extra='No provider console, backup restore, real Redis key scan or private record inspection. At-rest encryption, exact regions, provider telemetry retention and offline downloads remain unverified.')

# Supplementary source anchors.
for key,path,needle,flowkeys in [
 ('mediaauth','backend-logic/mediaArch/mediaContract.js',None,'media mainmsg'),
 ('mediarouter','backend-logic/mediaArch/mediaRouter.js',None,'media mainmsg'),
 ('supportreads','backend-logic/verseSupportArch/supportReadAdapters.js',None,'support'),
 ('selfsignal','backend-logic/verseArch/selfVerseSignals/selfVerseSignalService.js',None,'signals'),
 ('selfschema','backend-logic/verseArch/schemas/selfVerseSignalSchema.js',None,'signals'),
 ('reader','backend-logic/verseArch/recipes/readerMetadata.js',None,'publishing'),
 ('showcase','backend-logic/verseArch/recipes/showcaseMetadata.js',None,'publishing'),
 ('privateattach','backend-logic/verseArch/channelHub/attachments/privateAttachmentStorage.js',None,'versemsg'),
 ('opretention','backend-logic/verseArch/operationalTelemetry/operationalTelemetryService.js','eventsDays','observer admin'),
 ('aimigration','backend-logic/scripts/sql/2026-09-04_intelligence_core_ledger.sql','400 days','aicost')]:
 E[key]=ev(key,path,needle,'Path-specific processing and retention evidence')
 for f in flows:
  if f['id'][3:] in flowkeys.split():f['evidence_ids'].append(E[key])

def fe(fs):return sorted({e for f in flows if f['id'][3:] in fs.split() for e in f['evidence_ids']})
recipients=[]
for key,name,data,route,state,fs in [
 ('public','Public visitors','Public profiles/posts/works and public-bucket media','Public API/media references; a public object does not require membership','active/exposed','media publishing creation'),
 ('members','Friends and authorized participants','Audience-filtered profiles, messages, content/media and activity','Relationship/thread/Verse/channel checks; prior downloads cannot be recalled','active/exposed','profile mainmsg versemsg presence'),
 ('owners','Verse owners/moderators','Scoped community content/member/config/moderation and support decisions','Capability and membership checks; no blanket ownership of member IP or private data','active/exposed','ownership publishing support moderation'),
 ('operator','Rora operator/staff/service processes','Database/storage/logs/support/moderation and operational data; technical host/service-role access','Privileged sessions/tiers and host accounts; actual staff roster/manual practices unknown','active/exposed','admin support infrastructure'),
 ('ovh','OVH-hosted self-managed Supabase','PostgreSQL rows, objects, indexes, jobs, backups and service telemetry','Server processing on documented OVH data plane over private bridge','documented active, DB metadata directly observed','infrastructure'),
 ('railway','Railway application/worker hosting','API plaintext, inference images/text, credentials in protected runtime, logs and service/network metadata','Backend, workers and private bridge hosting','documented active; worker ledger corroborates work','embedding infrastructure'),
 ('vercel','Vercel frontend hosting','Visitor request/asset metadata and builds','Browser to app/landing/waitlist host','HTTP/browser observation and deployment evidence','visitor'),
 ('cloudflare','Cloudflare DNS/edge/media and operational API','Media bytes/cache references, visitor request/network metadata; infra metrics','Configured public media/CDN and monitoring; DNS alone does not prove every page is proxied','documented media topology; no dashboard check','media infrastructure visitor'),
 ('tailscale','Tailscale private networking','Service/device identity, connection/routing metadata; application bytes traverse tunnel','Private Railway/OVH networking; management API/collector','documented active topology','infrastructure'),
 ('redis','Redis runtime; hosting details require operator confirmation','rl:* counters may contain raw email/IP/user/session; ranking cache and pub/sub envelopes','Backend rate limits/cache/realtime; local URL configured; no key/value scan','configured/source traced','session hubsignals infrastructure'),
 ('resend','Resend transactional email capability','Recipient/sender/subject/code/text/html and optional unread-count digests','api.resend.com/emails when selected configured sender','Live selected DB mode log; local key absent; deployed account needs confirmation','signup session presence'),
 ('googleoauth','Google sign-in','OAuth request/consent metadata; imported id/email/name/avatar','Optional browser/provider/backend exchange; profile/email scopes','source-exposed; provider console not inspected','oauth'),
 ('discord','Discord login/link','identify/email and optionally connections; profile/avatar','Optional OAuth and connector snapshot','source-exposed; deployed scopes unverified','oauth connectors'),
 ('googlefonts','Google Fonts and font CDN','Browser IP, user-agent/referrer/request metadata','Direct fonts.googleapis.com/fonts.gstatic.com','Observed production app/landing/waitlist; current local landing self-hosts fonts','visitor'),
 ('openai','OpenAI inference API','Text Verse briefs and schemas; naming representative image URLs/captions; usage/output','Responses adapter store=false; DB-selected roles','Active routing and aggregate successful ledger calls observed','creation seed aicost'),
 ('anthropic','Anthropic inference API','Bounded credential-redacted operational/anomaly context and output/usage','Messages adapter; current Observer roles','Active routing and aggregate successful ledger calls observed','observer aicost'),
 ('vision','Google Cloud Vision SafeSearch','imageUri/fetched image and request metadata; likelihood results','Worker optional API; embed and moderation-queue failure handling differs','Capability; deployed worker key/actual calls not proved','embedding moderation mainmsg'),
 ('embed','Hosted Rora OpenCLIP embedding service','Text/images/URLs plus job/target identifiers and512dim vectors','Pretrained model inference inside hosted worker, not user device','Worker execution success observed','embedding aesthetic signals'),
 ('pexels','Pexels API and image CDN','Import search/source IDs; photos/creator/license metadata; browser requests if direct','Seed import/source fetch and retained assets','Established source provenance; current volume unqueried','seed external'),
 ('openverse','Openverse adapter','Query, image/source/license/creator metadata','Server import adapter','Capability found; active import not proved','seed'),
 ('giphy','Giphy API/media CDN','Search query/lang/rating/pagination; browser metadata on previews/media','Authenticated backend search proxy then direct media URLs','Capability, local key absent; authenticated production picker not exercised','external'),
 ('remotecontent','User-selected external content/link hosts','Request network metadata and fetched source/creator information','Browser, backend or worker depending path; arbitrary user-selected URLs','Conditional; exhaustive arbitrary future hosts cannot be enumerated','external seed embedding'),
 ('spotify','Spotify optional connector','OAuth/profile/current and recent listening requests','Scopes user-read-currently-playing/user-read-recently-played; encrypted retained tokens','Local unconfigured; deployed enablement unknown','connectors'),
 ('livekit','Configured LiveKit endpoint','Audio/video/room/participant/session/network data if joined','Client/provider media with backend token/room/webhook calls','Local unconfigured; deployed enablement/Cloud vs selfhost unknown','calls'),
 ('oldsupabase','Old managed Supabase project','Frozen older DB/storage copies and project metadata','Historical production before OVH cutover','Legacy retained per dated report; not current primary','infrastructure deletion')]:
 recipients.append({'id':'REC-'+key,'name':name,'data_categories':data,'routing_and_condition':route,'implementation_state':state,'location':'Contracted region/edge processing location not verified; user/staff locations also unknown. See system topology for documented host roles.','retention':'Provider logs, snapshots, settings and contractual retention unknown; Rora-side rules do not determine vendor retention.','legal_role':'Technical recipient; legal controller/processor/other classification deferred to research and contracts.','processing_flow_ids':['FL-'+x for x in fs.split()],'evidence_ids':fe(fs)})

controls=[]
for key,name,behavior,limits,fs in [
 ('browser','Browser storage','Browser can clear/block cookies/storage; local/session preferences and drafts persist.','No universal logout wipe; disabling cookies can break login and does not stop host logs.','visitor signup session'),
 ('signup','Signup restart/correction','Edit fields/restart and clear draft; token validity expires.','No eager age-rejection erasure or pre-account export/erasure UI established.','signup oauth waitlist'),
 ('birthday','Birthday completion','Authenticated null-only exact-date completion, >=16 calendar validation.','No edit of existing DOB, guardian verification or global API eligibility denial.','age'),
 ('sessions','Session management','List coarse devices, revoke own other sessions, logout.','Not provider-session revocation, log or browser draft erasure.','session oauth calls'),
 ('security','Password/email2FA','Current-password change, code reset and optional email2FA.','Challenge validity differs from retained-row lifetime; selected email log mode prevents delivery.','session'),
 ('oauth','Link/unlink/connectors','Identity safeguards; Spotify disconnect clears tokens/status.','Provider-side revocation and historical activity erasure not guaranteed.','oauth connectors'),
 ('profile','Profile and audiences','Edit identity/profile fields and individual field/activity audiences.','Internal persona linkage and previously received copies remain.','profile presence commercial'),
 ('block','Block/restrict/mute','Communication/projection/unread/hide controls.','Not erasure or recall of public objects and recipient copies.','profile mainmsg versemsg moderation'),
 ('notifications','Notification/digest settings','Emission rules and explicit email digest opt-in/frequency.','Source event remains; running digest schedule unverified.','presence'),
 ('content','Content edit/removal','Target-specific owner checks; message byte helper, soft/hard work/resource paths.','No uniform byte/CDN/moderation/history erasure.','maincontent mainmsg media publishing'),
 ('messages','Conversation controls','Send/edit/delete where authorized, close/hide/leave.','Plaintext server data; Main attachments public; other people can retain copies.','mainmsg versemsg calls'),
 ('verseowner','Owner administration','Configure/publish/archive/transfer/remove/moderate within scope.','Does not grant ownership of all member IP; generated identity images are public.','creation ownership publishing'),
 ('recommendations','Main recommendations','allowPersonalization/allowTasteLearning/allowCooccurrenceLearning and useTaste/useSimilarity/useFriendSignals/useMomentum gate distinct operations; selected projection/checkpoint removal.','Raw linked hub events continue; daily aggregation lacks setting lookup.','hubsignals'),
 ('aesthetic','Aesthetic learn/reset','taste.tracking and taste.resetAt gate selected tracker reads/history windows.','Separate profile writers and existing vectors can continue; reset not history erasure.','aesthetic signals embedding'),
 ('search','Save search history','discovery.saveSearchHistory gates named history writer.','searchSubmit retains query in feed meta and learns taste even when false.','aesthetic'),
 ('report','Content/user report','Authenticated reason/details/evidence and scoped review.','Evidence may outlive content; response deadline not established.','moderation'),
 ('appeal','Moderation appeal','Eligible submission with statement and review/uphold/overturn/escalate.','Not universal; some bans marked appeal_eligible:false.','moderation'),
 ('support','Contact/bugs/feedback','Current business contact plus authenticated case routes/staff responses.','No comprehensive user-data export, exact-DOB correction or privacy-request SLA found.','support waitlist deletion'),
 ('supportgrant','Scoped owner support grant','Purpose and bounded1h..7day read capabilities; expiry/revoke checked.','Does not constrain host/database operators or recall prior copies.','support'),
 ('accountdelete','Account deletion/cancel','Authenticated request,30day hold, normal owner blocker and force dormancy.','Schedule and full cross-store purge not proven; broader privacy requests separate.','deletion'),
 ('persona','Leave/deactivate','Hide/deactivate/restore and due-date purge script.','Not account deletion; job/failure-handling gaps.','personadelete profile ownership')]:
 controls.append({'id':'UC-'+key,'name':name,'implemented_behavior':behavior,'limits':limits,'processing_flow_ids':['FL-'+x for x in fs.split()],'evidence_ids':fe(fs),'implementation_state':'source-exposed; runtime proof only where cited'})

retention=[]
for key,scope,interval,mechanism,observed,fs,refs in [
 ('auth','Pending and verification','Pending30min; verification/reset10min validity','Expired/consumed/code-age cleanup function/scripts; schedule unproved','73 expired pending/107 expired codes observed','signup session oauth','runtime authcleanup'),
 ('session','App/privileged sessions','App30days rolling and15min DB prune; staff8h; step-up5min','Session store/revoke/expiry checks','Source and anonymous cookie metadata, no account session exercised','session admin','server security privsession privauth browser'),
 ('delete','Account/persona lifecycle','Account30day hold; persona purge_after','Standalone sweeps suggested; nontransactional error/retry gaps','No due account requests; no proof purge works','deletion personadelete','delete deletemodel manifest runtime synthetic'),
 ('impression','Impressions, unread signals, tripwires','Impressions30days and unread30days daily; tripwire60days weekly','In-process timer/model deletes','Recorded success for impression/message signals; weekly run not established','aesthetic presence','server versemodel runtime'),
 ('taste','V2 checkpoints vs history','Checkpoints730days retain_until; current profile until selected reset/delete; raw history no generalTTL','Daily checkpoint prune, setting-driven projection removal','Checkpoint cleanup success observed','hubsignals aesthetic','server recs runtime'),
 ('inbox','Inbox and activity','Inbox dismissed/archived30days/all90days; activity scripts friend/userVerse14days/connector30days','Standalone scripts, no verified live schedule','Configured/proposed intervals, not operating guarantees','presence connectors','inboxcleanup'),
 ('observer','Observer/operational data','Observation30d/run90d/analysis+report180d/anomaly+recommendation365d; operational event90d/hour400d/day1095d/slices<=400d; current rollups separate','Retention/recompute/prune code; host logs independent','Not every table/scheduler execution proved','observer admin','observerretention opretention runtime'),
 ('ledger','AI accounting','Migration retain_until default400days runs/calls/gaps; route/pricing revisions separate','Columns not self-executing; universal active prune not established','0 expired calls soon after introduction is not purge proof','aicost creation seed','aimigration ledger runtime'),
 ('media','Objects/attachments','No public-object automatic expiry; private URL token expiry differs from data deletion','Target-specific delete/stage cleanup; account-global traversal unproved','Bucket flags verified, no actual objects fetched','media mainmsg versemsg','upload resource privateattach db'),
 ('browser','Browser drafts/caches','Signup local fallback6h on read/session path bypass; OAuth pending15min; impression/deep-link10min; other local data no generalTTL','Read/clear/session/manual browser controls','Source plus anonymous keys observed','visitor signup oauth aesthetic','register oauthui browser hubresume'),
 ('audit','Moderation/support/audit','No general maximum established','Selected actor reference nulling leaves JSON/text/subject/evidence','No real records inspected','moderation support admin','subjects deletemodel manifest db'),
 ('backup','Backups/migration copies','No rotation/erasure/restore-reconciliation interval established','Dated OVH backup evidence; retained managed/stopped WSL;16 migration tables','Metadata/nonzero estimates; no offline user records read','infrastructure deletion','infra db runtime'),
 ('unknown','Remaining core data','No duration/universal enforcement established','Specific content/account lifecycles may apply with known limits','No reassuring period invented','profile maincontent publishing ownership embedding signals commercial waitlist','db manifest')]:
 retention.append({'id':'R-'+key,'scope':scope,'configured_interval_or_trigger':interval,'enforcement_and_schedule':mechanism,'execution_evidence':observed,'processing_flow_ids':['FL-'+x for x in fs.split()],'evidence_ids':[E[x] for x in refs.split()]})
for f in flows:f['retention_rule_ids']=[r['id'] for r in retention if f['id'] in r['processing_flow_ids']] or ['R-unknown']
browser=[]
for key,name,kind,fields,ttl,purpose,path,needle in [
 ('session','connect.sid','cookie','Opaque signed session ID','30days rolling; logout/revoke; DB prune15min','App session; HttpOnly, host-only path/, production Secure/SameSite=None; local override Lax','backend-logic/server.js','session('),
 ('xsrf','XSRF-TOKEN; legacy csrf_token read compatibility','cookie','CSRF token category','Session/no explicit expiry','Readable; path/; production Secure/SameSite=None. Observed on api.rorasocial.com before login; legacy read does not prove current write','backend-logic/server.js','XSRF-TOKEN'),
 ('priv','priv_session','cookie','Privileged session token','8h max; expiry/revoke','HttpOnly/Secure/SameSite=Strict; protected cookie path omitted to avoid administrative URL disclosure','backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js','COOKIE_NAME'),
 ('lastvisit','lastVisit','cookie','Timestamp','Session cookie; no expires','Legacy welcome recency; path/; writer does not set Secure/HttpOnly/SameSite; mounted reachability unresolved','rora-frontend/src/pages/Components/welcome.jsx','document.cookie ='),
 ('registersession','rora:signup:register:draft:v1','sessionStorage','step,signupToken,email,verificationCode,username,displayName,backerKey,legalAccepted,tokenExpired,statusText,skipStepNotice,updatedAt','Session returned before localTTL check; success/restart clear','Resume signup; password/DOB omitted','rora-frontend/src/pages/Register.jsx','writeRegisterDraft({'),
 ('registerlocal','rora:signup:register:draft-local:v1','localStorage','Same signup fields, including signupToken and verificationCode','6h on fallback read; no background cleanup','Resume signup; not universally cleared by logout','rora-frontend/src/pages/Register.jsx','REGISTER_DRAFT_LOCAL_STORAGE_KEY'),
 ('oauthsession','rora:signup:register-complete:draft:v1','sessionStorage','token,via,next,username,displayName,backerKey,legalAccepted,updatedAt','Session; success/restart clear; separate from localTTL','Resume OAuth completion; no DOB/password','rora-frontend/src/pages/RegisterComplete.jsx','writeRegisterCompleteDraft({'),
 ('oauthlocal','rora:signup:register-complete:draft-local:v1','localStorage','Same OAuth completion fields','6h on fallback read','Resume OAuth; JS-readable token','rora-frontend/src/pages/RegisterComplete.jsx','REGISTER_COMPLETE_DRAFT_LOCAL_STORAGE_KEY'),
 ('oauthintent','rora.oauth.pending; rora.oauth.trace','sessionStorage','provider,intent,createdAt,trace,next; trace string','Pending15min; trace flow-cleared, no independentTTL','OAuth return/correlation','rora-frontend/src/main/utils/oauthIntent.js','OAUTH_PENDING_KEY'),
 ('motion','rora-landing-motion','sessionStorage','paused/running','Tab session','Landing motion setting; observed local','rora-landing/src/hooks/usePageMotion.js','sessionStorage'),
 ('impression','rora.main.verses.impressions.v1','sessionStorage','Exposure IDs/keys and timestamps','10min dedup/read pruning; tab lifetime','Suppress repeated product impressions','rora-frontend/src/main/verses/verseEvents.js','IMPRESSION_STORAGE_KEY'),
 ('return','rora.main.deepLinkOrigin; history.state roraDeepLinkReturn/roraDeepLinkRestore','sessionStorage/history','pathname,search,createdAt,scroll/navigation state','10min origin read check/consumption; history independent','Return navigation may retain query context','rora-frontend/src/main/utils/deepLinkReturn.js','STORAGE_KEY'),
 ('thread','main.messages.openThreadId','sessionStorage','Thread ID','Consumed on message navigation; otherwise tab','Open chosen conversation','rora-frontend/src/main/messages/MessagesSection.jsx','main.messages.openThreadId'),
 ('mainsearch','rora.main.recent-searches.v1:{userId}','localStorage','Recent search text/target entries','Bounded list; no clockTTL established','Per-account local search convenience','rora-frontend/src/main/MainShell.jsx','recentSearchStorageKey'),
 ('likes','rora.main.profile.likes.{userId}','localStorage','Liked profile/publication IDs','NoTTL','Like UI cache','rora-frontend/src/main/sections/ProfileSection.jsx','likesStorageKey'),
 ('tracker','aesthetic:tracker-seen:{verseType}:{verseId|global}:{subAccId|self}','localStorage','Core/evolution signature or seen marker','Until replaced/clear; noTTL','Aesthetic update display state','rora-frontend/src/verses/aestheticTrackerSignal.js','aesthetic:tracker-seen'),
 ('launcher','rora:selfVerseCmdLauncher:pos:v2; rora:selfVerseCmdLauncher:collapsed:v2','localStorage','x/y; collapsed boolean','NoTTL','Command launcher UI','rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx','POS_KEY'),
 ('postdraft','rora:aesthetics:postDraft:{verseId}','localStorage','Text/caption/tag/edit metadata envelope; file objects excluded','Until publish/delete/manual clear; noTTL','Resume composer; key not account-scoped','rora-frontend/src/blocks/features/overlays/postCuration.jsx','draftKey'),
 ('setup','rora.channel_hub.setup_tasks.{verseId|anon}','localStorage','Task completion map','NoTTL','Owner setup convenience','rora-frontend/src/blocks/features/ownerSetupBlock.jsx','localStorageKey'),
 ('versesearch','rora:{verseType}:user-search-history; rora:{verseType}:tablet:user-history','localStorage','Recent searched-user display/target entries; legacy fallback','NoTTL','Verse-type key not account-scoped','rora-frontend/src/blocks/features/navBarBlock.jsx','userHistoryKey'),
 ('hubresume','rora:channel-hub:v1:resume:u{userId}:v{verseId}','localStorage','version,roomId,channelId','Replace/clear/version check; noTTL','Resume channel/room; separate composer contract memory-only','rora-frontend/src/blocks/features/channel-hub/contracts/semanticState.js','hubResumeStorageKey'),
 ('appearance','portal_pfp_{accountId}; portal_bg_{accountId}; portal_bg_opacity_{accountId}','localStorage','Locally cropped JPEG data URLs, opacity','Reset/clear; noTTL','Privileged root appearance, not product profile upload','rora-admin-portal/src/lib/appearance.js','getPortalPfpKey')]:
 eid=ev('browser-'+key,path,needle,'Browser key read/write semantics')
 browser.append({'id':'BS-'+key,'name_or_pattern':name,'mechanism':kind,'field_names_or_categories':fields,'lifetime_and_clearing':ttl,'purpose_and_choice':purpose,'domain_path_security':'Origin scoped and JS-readable unless cookie attributes above say otherwise; no universal logout clear established.','implementation_state':'legacy unresolved' if key=='lastvisit' else 'active/exposed in source','environment':'current working tree; anonymous observations separately recorded','evidence_ids':[eid,E['browser']],'processing_flow_ids':['FL-'+('visitor' if key in ('motion','lastvisit') else 'signup' if key.startswith('register') else 'oauth' if key.startswith('oauth') else 'admin' if key in ('priv','appearance') else 'session' if key in ('session','xsrf') else 'aesthetic' if key in ('tracker','postdraft','versesearch') else 'versemsg' if key=='hubresume' else 'profile')]})

findings=[]
for key,priority,title,detail,fs,refs,track,action in [
 ('01','P1','Private Main message bytes use public storage','Uploader defaults to public rora-media (live flag verified); fallback files are publicly served. Membership checks only govern message rows.','mainmsg media','messages upload server db mediaauth','engineering','Private delivery/migration decision and isolated unauthed/revoked-member byte tests.'),
 ('02','P1','Request logs can retain authentication material','Pino-http has no redaction configuration; installed serializer preserves Cookie/Authorization/code query in synthetic check. Real logs not inspected.','session oauth infrastructure','server logger synthetic','engineering/operations','Boundary redaction; sanitized deployed sink check; historical log retention/access decision.'),
 ('03','P1','Aesthetic choices do not govern every writer/history copy','Tracking gate affects some reads, separate profile writers continue; disabled search history still retains query in event meta and updates taste.','aesthetic hubsignals','verse events daily settings','engineering/notices','Define collection/use/reset semantics across writers/readers/jobs and verify isolated opt-out fixtures.'),
 ('04','P1','Complete cross-store erasure is unproved','No demonstrated global object/Redis/provider/log/backup/migration purge;16 migration tables retained. Null references can leave linkable JSON/text/subject IDs.','deletion media infrastructure moderation','deletemodel manifest db runtime infra','engineering/operations','Per-category/store erasure and backup restore reconciliation; demonstrate byte/derived-copy cleanup.'),
 ('05','P1','Cleanup scheduling and retry safety gaps','Account sweep only suggested schedule; runtime never calls manifest guard;9 direct-user FK columns unclassified. Early deletion-request user nulling can impair retry linkage. Persona sweep continues on some errors.','deletion personadelete','accountcron deletemodel manifest synthetic personapurge','engineering/operations','Isolated failure/retry proof, FK disposition coverage and observable operating schedules. Unclassified FK is not proof a row survives.'),
 ('06','P1','Age enforcement and policy rollout differ','Live birthday schema, local final validators/UI, deployed old policy. Pending credentials can precede server DOB check; requireAuth does not globally enforce missing birthday/assent.','age signup oauth','birthdayreport browser birthday guard signup','release/engineering/privacy','Audience and exact-date necessity decision; complete release alignment, correction/rejection handling.'),
 ('07','P1','AI and inferred-data purposes absent from current disclosure','Observed OpenAI translation/naming, Anthropic operational advice; hosted embeddings and optional Vision. No verified provider zero-retention/no-training arrangement.','creation seed observer embedding aicost aesthetic','runtime planner provider observer openai embed','privacy/vendor review','Verify applicable provider account/contract settings and naming input eligibility (view/query lacks visibility filters, F-20); assess disclosures.'),
 ('08','P2','Assent evidence can fail or overwrite history','Completion catches acceptance persistence failure; accept endpoint stamps current server versions, and latest settings overwrite prior accepted versions/times.','signup oauth age','signup consent versions','engineering/policy process','Durable acceptance failure behavior/version hash/history and rollout/reacceptance tests.'),
 ('09','P2','Policy manual-deletion description and broader rights tools differ','Self-service hold/force/blocker exists; policy says beta manual. General personal-data export, DOB correction UI and rights-request SLA/verification procedure not found.','deletion support age','privacy delete birthdayservice feedback','privacy/process/engineering','Describe actual capabilities; separate account deletion from broader data-request process.'),
 ('10','P2','Signup browser drafts retain tokens and verification codes','Current draft includes signupToken/verificationCode and identity/backer data in local/session storage;6h check only local fallback, not returned session draft.','signup oauth','register oauthui','engineering/cookies','Minimize sensitive fields; align expiry/scope/success/restart/logout cleanup.'),
 ('11','P2','Creation images public independently of Verse privacy','Creation visual resource is always visibility public for hero/background/search.','creation media ownership','translation resourceservice db','product notice/engineering','Confirm public identity/discovery intent and upload notice, or change access behavior later.'),
 ('12','P2','No universal original metadata stripping','Server writes file.buffer unchanged; crop/dimension parsing does not strip every original.','media mainmsg creation','upload resource multer','privacy/engineering decision','Decide per-route sanitation/original retention; avoid universal EXIF-removal claim.'),
 ('13','P2','Email capability differs from observed sender selection','Live DB email_sender_mode log; local Resend key absent. Actual deployed email account and tracking/digest schedule unverified.','signup session presence waitlist','runtime email synthetic digest','operations/privacy','Read-only deployed selection/provider check; confirm delivery, bounce/open/click and optional marketing practices.'),
 ('14','P2','Configured retention is not proof of operating purge','Standalone auth/account/persona/inbox scripts lack verified schedule; retain_until does not run itself. Selected in-process retention successes were observed.','infrastructure observer aicost deletion','server runtime authcleanup accountcron observerretention aimigration','operations/privacy','Assign owner, schedule, metric and exception handling per category before lifetime promises.'),
 ('15','P2','Owner/member/staff relationships need distinct Terms treatment','Community administration, scoped support and operator DB access differ. Owner authority does not transfer member copyrights or all personal data.','ownership publishing support admin moderation','verse supportreads controlplane terms','terms/operator decisions','Research publication licenses, owner duties, transfer/removal/continuity and member expectations.'),
 ('16','P2','Policy/contact sources have different release states','Working Privacy Sep5/business contact versus production March12/historical personal-domain contact; local landing differs from production.','visitor signup age','browser privacy terms versions legalreport landingreport','release/legal maintenance','Approved effective date/version/notice/changelog/link rollout coordinated with concurrent work.'),
 ('17','P3','Optional and legacy systems cannot be described uniformly active','Retained old recipe instances/tables; local Spotify/LiveKit/Vision/Giphy unconfigured does not establish deployed disablement; Openverse adapter is capability only.','signals connectors calls seed external','db runtime synthetic calls spotify','policy inventory/operations','Verify deployment-specific flags/providers and distinguish availability from historical retention.'),
 ('18','P2','Operational redaction does not universally exclude personal information','Credential pattern/key redaction leaves arbitrary strings/route/error context and identifiers potentially identifying; AI ledgers link runs to actors/Verses.','observer aicost','observer observerredact ledger','engineering/privacy','Allowlist provider payload fields and test synthetic personal-text cases; retention/vendor disclosure.')]:
 findings.append({'id':'F-'+key,'priority':priority,'title':title,'detail':detail,'processing_flow_ids':['FL-'+x for x in fs.split()],'evidence_ids':[E[x] for x in refs.split()],'follow_up_track':track,'next_verification_or_action':action,'implementation_state':'source discrepancy or explicitly bounded uncertainty','environment':'current working tree; runtime only as specified','evidence_strength':'traced implementation/direct observation as cited','coverage_disposition':'fully traced finding with impact/lifecycle limits stated','resolution_status':'deferred: read-only recon; no fix performed'})
# Complete relation/column reconciliation: every discovered relation gets an explicit disposition.
systems=[]
for key,name,state,scope,fs in [
 ('web','Public frontends: rora-frontend, rora-landing, rora-waitlist','active/exposed; local and deployed differ','Public routes/auth/content/settings/example landing','visitor signup profile'),
 ('api','backend-logic and shared contracts','active/exposed','HTTP authority, content, auth and service orchestration','session creation mainmsg versemsg'),
 ('data','Self-hosted Supabase stack on documented OVH plane','active/exposed','Public domain tables plus Supabase auth/storage/realtime/framework relations','infrastructure'),
 ('workers','Embedding/aesthetic/recommendation and retention workers','active with specific optional/foundation paths','Hosted inference, seed source imports, derived signals and lifecycle jobs','embedding seed hubsignals aesthetic'),
 ('admin','Administrative portal, moderation, control plane and Observer','active/exposed capabilities','Staff authority, cases, support grants, automated diagnosis and bounded operations','admin moderation support observer'),
 ('external','Conditional external service processing','per-recipient state','Provider payloads, media fetching and optional connectors/calls','aicost external connectors calls'),
 ('legacy','Retained legacy recipes and migration systems','legacy with retained data','Retired/disabled recipes, migration_backup, old managed and stopped WSL copies','signals infrastructure'),
 ('device','Browser and in-process ephemeral state','active/exposed','Cookies/local/session/history, app maps, rate counters, request payloads','visitor session signup')]:
 systems.append({'id':'SYS-'+key,'name':name,'implementation_state':state,'scope':scope,'processing_flow_ids':['FL-'+x for x in fs.split()],'evidence_ids':fe(fs),'coverage_disposition':'partly traced' if key in ('legacy','external') else 'fully traced system boundary; per-container gaps below'})

containers=[];elements=[]
tableflows=collections.defaultdict(list)
for f in flows:
 for name in f['table_names']:tableflows[name if '.' in name else 'public.'+name].append(f['id'])
# Remaining shared config/event reference collections are named, not silently omitted.
fallback={
 'verse_events':'ownership', 'verse_service_bindings':'admin','verse_service_results':'admin','verse_service_taps':'admin',
 'verse_operational_events':'observer','verse_operational_rollups':'observer',
 'verse_metadata':'infrastructure','verse_settings':'infrastructure','verse_configs':'infrastructure','verse_config_revisions':'ownership',
 'verse_seed_asset_events':'seed','verse_resource_import_runs':'seed'}
allnames={t['schema']+'.'+t['name'] for t in db['tables']}
classification_unassigned=[]
def category(col):
 s=col.lower()
 if re.search('password|secret|token|code_hash|totp|credential|session|(^sid$)',s):return 'authentication/security material; potentially highly linkable'
 if re.search('birth',s):return 'exact birthday/age information'
 if re.search('email|username|display_name|full_name|instagram|phone',s):return 'direct identity/contact information'
 if re.search('(^|_)(user|actor|owner|reporter|sender|recipient|member|subaccount|sub_account|participant|account)(_id|$)',s):return 'person/account/persona relationship identifier'
 if re.search('(^ip$|ip_|_ip$|user_agent|browser|device|network)',s):return 'device/network/security metadata'
 if re.search('emb|vector|taste|score|weight|cluster|signal|fingerprint',s):return 'derived feature/score or operational fingerprint; not presumed anonymous'
 if re.search('body|text|caption|description|bio|note|reason|content|payload|meta|context|snapshot|settings|config|attachment|media|url',s):return 'content/structured envelope; may contain people or personal data'
 if re.search('_at$|timestamp|date|expire|retain|purge',s):return 'time/lifecycle metadata, linkable with row'
 return 'domain reference/state/value; linkability depends on parent row and flow'
for t in db['tables']:
 name=t['schema']+'.'+t['name'];schema=t['schema'];cid='ST-db-'+name
 fs=tableflows.get(name,[])
 disposition='fully enumerated metadata; processing partly traced'
 state='active/exposed relation; current use depends on linked flows'
 note='Column existence does not prove current collection. Flow and writer evidence determine activity; no user rows sampled.'
 if schema=='migration_backup':
  fs=['FL-infrastructure','FL-deletion'];state='legacy with retained data';note='16 copied relations; nonzero estimated live counts. Mirrors include historical credentials, sessions, messages, profiles and jobs. No active purge linkage established.'
 elif schema!='public':
  fs=['FL-infrastructure'];state='platform/foundation relation; active personal-row use not established';note='Supabase/framework relation enumerated, not user records. Public app uses custom rora/session auth; auth schema presence alone is not proof current Supabase Auth usage. Storage and realtime metadata can describe objects/events. net/vault metadata only, no payload/secret reads.'
 elif not fs:
  if t['name'] in fallback:fs=['FL-'+fallback[t['name']]]
  else:
   fs=['FL-infrastructure'];classification_unassigned.append(name)
   note='Enumerated metadata and source-reference reconciliation only; no distinct active business writer/reader proven. Requires follow-up before assigning personal purpose.'
  state='foundation/reference or activity unresolved from safe evidence'
 cols=[c for c in db['columns'] if c['table_schema']==schema and c['table_name']==t['name']]
 refs=discovery['table_references'].get(t['name'],[]) if schema=='public' else []
 c={'id':cid,'name':name,'kind':'database view' if t['kind'] in ('v','m') else 'database relation','system_id':'SYS-legacy' if schema=='migration_backup' else 'SYS-data','implementation_state':state,'environment':'production observation via existing backend DB connection','evidence_strength':'direct metadata observation; no actual row values','coverage_disposition':disposition,'processing_flow_ids':fs,'column_names':[x['column_name'] for x in cols],'rls_enabled':t['rls'],'force_rls':t['force_rls'],'foreign_keys':[x for x in db['foreign_keys'] if x['schema']==schema and x['table_name']==t['name']],'policy_names':[x['policyname'] for x in db['policies'] if x['schemaname']==schema and x['tablename']==t['name']],'trigger_names':[x['tgname'] for x in db['triggers'] if x['schema']==schema and x['table_name']==t['name']],'source_reference_candidates':refs,'retention_rule_ids':sorted({r for f in flows if f['id'] in fs for r in f['retention_rule_ids']}) or ['R-unknown'],'evidence_ids':[E['db']],'notes':note}
 containers.append(c)
 for col in cols:
  colname=col['column_name'];typ=col['data_type'];eid='DE-db-'+name+'.'+colname
  elements.append({'id':eid,'storage_container_id':cid,'path':name+'.'+colname,'type':typ,'database_type':col['udt_name'],'nullable':col['is_nullable']=='YES','source':'Supplied, observed, imported or derived as detailed by linked flow; untraced columns explicitly unresolved.','category_and_linkability':category(colname),'implementation_state':state,'processing_flow_ids':fs,'recipient_ids':sorted({r for f in flows if f['id'] in fs for r in f['recipient_ids']}),'retention_rule_ids':c['retention_rule_ids'],'user_control_ids':sorted({r for f in flows if f['id'] in fs for r in f['user_control_ids']}),'evidence_ids':[E['db']],'structured_content':'Open/unbounded JSON envelope; named static writer/schema field candidates in source-payload-shapes.json and DE-shape entries; spreads are not exhaustively resolved.' if typ in ('json','jsonb') else None,'visibility_caution':'Flow recipients are possible audiences; not every column is sent to every recipient. Password/DOB/internal IDs are not ordinary public projections. See flow authorization and provider payload envelope.'})

for b in db['buckets']:
 cid='ST-bucket-'+b['id'];fs=['FL-media','FL-mainmsg','FL-creation'] if b['public'] else ['FL-media','FL-versemsg']
 containers.append({'id':cid,'name':b['id'],'kind':'object bucket','system_id':'SYS-data','implementation_state':'active/exposed storage configuration','environment':'production observation','evidence_strength':'direct metadata observation','coverage_disposition':'fully traced bucket boundary; individual objects intentionally excluded','public':b['public'],'max_bytes':b['file_size_limit'],'allowed_mime_types':b['allowed_mime_types'],'processing_flow_ids':fs,'retention_rule_ids':['R-media','R-backup'],'evidence_ids':[E['db'],E['upload'],E['resource']]})
 elements.append({'id':'DE-object-'+b['id'],'storage_container_id':cid,'path':'object.{key,bytes,contentType,size,metadata}','type':'arbitrary permitted file bytes + metadata','source':'User upload/import, potentially depicting or naming nonusers','category_and_linkability':'Object keys link to account/thread/content; raw files may retain embedded metadata','implementation_state':'active/exposed','processing_flow_ids':fs,'evidence_ids':[E['upload'],E['resource']], 'allowed_envelope':'Route MIME/size validation plus bucket metadata; see FL-media. No actual object key/body included.'})

extra_containers=[
 ('redis-rate','Redis rl:{operation}:{email|IP|user|session|target} keys','Counter/window/expiry; limits differ by handler; expiry on initial INCR; fallback in-memory','session signup admin infrastructure','R-auth'),
 ('redis-bus','Redis realtime pub/sub','Semantic event/invalidation envelopes; pub/sub not a durable message archive; infrastructure persistence/logs separate','presence mainmsg versemsg infrastructure','R-unknown'),
 ('memory','In-process maps/caches','Recommendation snapshot45sec; GIF TTL/cap, waitlistIP1h/prune10min, auth/permission/containment caches, realtime connections. Cache memory not automatically Redis.','visitor hubsignals external session infrastructure','R-unknown'),
 ('localfiles','Backend uploads/main-messages and operational file artifacts','Raw fallback attachments publicly served; operator export files and diagnostics separate','mainmsg media infrastructure','R-media'),
 ('logs','Application/worker/proxy/CDN logs','IP/URL/query/headers/error/IDs/timings; pino default exposure; collector redaction not global logger redaction','session observer infrastructure','R-unknown'),
 ('backups','Host backups/SQL+storage exports/retired WSL volumes/old managed project','Historical relational and object copies; snapshot verification from dated reports; contents never imported into this packet','infrastructure deletion','R-backup'),
 ('provider','Transient outbound provider payloads and vendor copies','Typed text/image/operational/oauth/email/connector/call payloads; vendor-side retention unknown','aicost creation seed observer oauth session connectors calls external','R-unknown'),
 ('browser','Browser cookies/local/session/history and in-memory state','Individually enumerated BS entries; no IndexedDB/service worker/advert SDK found in scoped runtime source','visitor signup oauth session aesthetic','R-browser'),
 ('payload','Source payload/JSON field catalogue','AST field names/types/identifier references, no literal values. Static candidates include operational scripts and unbounded spreads; not all active.','infrastructure','R-unknown')]
for key,name,fields,fs,ret in extra_containers:
 containers.append({'id':'ST-'+key,'name':name,'kind':'nonrelational/transient/logical container family','system_id':'SYS-device' if key in ('memory','browser') else 'SYS-external' if key=='provider' else 'SYS-api','implementation_state':'active or conditionally active as flow specifies','environment':'current working tree; runtime/configuration extent bounded in report','coverage_disposition':'partly traced; key/field shapes enumerated where safe','field_envelope':fields,'processing_flow_ids':['FL-'+x for x in fs.split()],'retention_rule_ids':[ret],'evidence_ids':fe(fs)})

# Each static object shape keeps individually named nested fields. Its enclosing storage destination
# is not fabricated: it is a source payload candidate unless explicitly traced by a flow.
pathflows=collections.defaultdict(set)
for f in flows:
 for eid in f['evidence_ids']:
  e=next(e for e in evidence if e['id']==eid)
  pathflows[e['path']].add(f['id'])
for s in shapes['shapes']:
 fs=sorted(pathflows.get(s['path'],set()))
 elements.append({'id':'DE-shape-'+s['id'],'storage_container_id':'ST-payload','path':s['path']+':'+str(s['line'])+':'+s['label'],'type':'source object/JSON schema field candidate','source':'Static AST; payload values omitted','category_and_linkability':'See linked processing envelope; nested fields named individually; arbitrary text/file contents cannot be enumerated','implementation_state':'static candidate; not evidence of active collection on its own','processing_flow_ids':fs or ['FL-infrastructure'],'evidence_ids':[E['brief']],'coverage_disposition':'partly traced; imported/spread/computed fields unresolved unless flow says otherwise','nested_fields':s.get('fields',[]),'spreads':s.get('spreads',[]),'source_shape_id':s['id']})
# Curated cross-cutting JSON differences whose collection/recipient/control differs materially.
for key,container,path,fields,meaning,fs in [
 ('legal','ST-db-public.rora_main_settings','settings.legal',['acceptedTermsVersion','acceptedTermsAt','acceptedPrivacyVersion','acceptedPrivacyAt'],'Server-owned current acceptance; overwrite, no append-only content-hash history','signup oauth age'),
 ('rec-traits','ST-db-public.verse_hub_events','context.recommendationTraits',['version','source','ownerUserId','recipeKey','archetypeKey','variantKey','modeKey','starterKey','tone','title','description','tagline','purpose','tags','topics','interests','categories','variantTopics','capabilities'],'Derived snapshot copied into event context; can survive deleted Verse. Outer context passthrough permits extra keys.','hubsignals'),
 ('query-copy','ST-db-public.verse_feed_events','meta',['query','seedText','seedTags'],'Search-history opt-out does not remove this query copy or taste update','aesthetic'),
 ('moderation-copy','ST-db-public.moderation_subject_state','metadata',['subject_type','subject_id','owner_user_id','metadata_snapshot','reason_codes','confidence_scores','ban_type','suspended_until'],'Different normalizer/state fields reside at row or nested level; JSON/evidence can retain linkability after actor nulling','moderation deletion'),
 ('resource-meta','ST-db-public.verse_resources','metadata',['authority','visualSlot'],'Verse creation visuals stored public independently of Verse privacy','creation media')]:
 elements.append({'id':'DE-explicit-'+key,'storage_container_id':container,'path':path,'field_names':fields,'type':'structured category envelope; exact nesting in source evidence','source':meaning,'category_and_linkability':meaning,'implementation_state':'traced source','processing_flow_ids':['FL-'+x for x in fs.split()],'evidence_ids':fe(fs)})
for b in browser:
 elements.append({'id':'DE-'+b['id'],'storage_container_id':'ST-browser','path':b['name_or_pattern'],'type':b['mechanism'],'source':'Browser application write/read','category_and_linkability':b['field_names_or_categories'],'implementation_state':b['implementation_state'],'processing_flow_ids':b['processing_flow_ids'],'browser_storage_id':b['id'],'evidence_ids':b['evidence_ids']})
for f in flows:
 f['storage_container_ids']=[c['id'] for c in containers if f['id'] in c['processing_flow_ids']]
 f['data_element_ids']=[d['id'] for d in elements if f['id'] in d['processing_flow_ids'] and not d['id'].startswith('DE-shape-')]
 f['source_payload_catalog_refs']=[d['id'] for d in elements if f['id'] in d['processing_flow_ids'] and d['id'].startswith('DE-shape-')]
# Final read-only lineage follow-up; no source/content row was queried.
E['views']=ev('views',str(OUT.relative_to(ROOT)/'view-facts.json'),None,'Live builder view and birthday CHECK definition','direct observation','production observation')
E['builder']=ev('builder','aestheticBuilder/discoverEmergentSeeds.js','const SQL_CANDIDATES','Builder source selection, caption/image payload and sample copies')
E['naming']=ev('naming','backend-logic/verseArch/aestheticNaming/aestheticNamingService.js','captionLines','Current neutral image/text provider invocation and local fallback')
E['exports']=ev('exports','rora-admin-portal/src/screens/TransparencyScreen.jsx','handleExport','Staff JSON/CSV aggregate report download; not user-data portability export')
for f in flows:
 if f['id']=='FL-seed':
  f['evidence_ids'] += [E['views'],E['builder'],E['naming']]
  f['transformation_and_downstream_use']='Live verse_builder_feature_sources unions embedded posts and approved processed seed assets. The post branch joins rora_posts and projects text_content/media URLs with no visibility or moderation filter (moderation_status is literal approved). Builder SQL filters verse/time/vector/canonical eligibility, not post visibility. Naming selects representative image plus up to10 captions and5 nearest canonical names/similarities with optional clusterSize; current service invokes the routed provider using imageUrlPart+textPart. Local deterministic fallback keeps discovery running if naming fails. It stores representative_source and up to50 sample_sources including captions/IDs/URLs.'
  f['remaining_copies_or_limits']='No actual private post/media/caption or provider prompt was read. Restricted-post eligibility is a conditional lineage finding, not proof of an actual private-content transmission; depends on the post having eligible features and clustering/naming execution.'
 if f['id']=='FL-age':
  f['evidence_ids'].append(E['views'])
  f['transformation_and_downstream_use']+=' Live DB CHECK accepts NULL or1900+ dates at least16years before CURRENT_DATE; this is a write-time constraint, not absence-of-DOB rejection.'
 if f['id']=='FL-admin':
  f['evidence_ids'].append(E['exports'])
  f['transformation_and_downstream_use']+=' Staff transparency UI downloads aggregate JSON/CSV; backer UI supports one-time raw-code CSV exports. These are distinct from general personal-data export.'
 if f['id']=='FL-aicost':f['evidence_ids'].append(E['naming'])
for r in retention:
 if r['id']=='R-observer':r['configured_interval_or_trigger']+=' Process-run evidence and client-error rows separately30days.'
for c in containers:
 if c['id']=='ST-memory':c['field_envelope']+=' Giphy response cache defaults300sec; recommendation snapshot45sec.'
findings.append({'id':'F-20','priority':'P1','title':'Aesthetic naming lacks a public-post eligibility boundary','detail':'Live source-view post branch has no post visibility/moderation filter and labels moderation approved; builder candidate query also lacks a visibility predicate. Eligible embedded post images/captions can reach naming. Actual private transfer was not observed.','processing_flow_ids':['FL-seed','FL-aicost','FL-embedding'],'evidence_ids':[E['views'],E['builder'],E['naming'],E['runtime']],'follow_up_track':'engineering/privacy/AI input notice','next_verification_or_action':'Define source eligibility; isolate restricted-post fixture through features/view/selection/provider mock; assess retained sample captions/URLs and opt-out/deletion effects.','implementation_state':'active source/database path; actual restricted payload occurrence unknown','environment':'production metadata plus current source','evidence_strength':'direct metadata observation/traced implementation; occurrence not established','coverage_disposition':'fully traced conditional path','resolution_status':'deferred: recon only'})

# All extracted policy clauses receive a practical disposition. Boilerplate legal choices are
# deliberately not certified as valid or enforceable by code inspection.
policy_docs=load('policy-claims.json');claim_matrix=[]
SUPPORTED='Supported and adequately described'
INCOMPLETE='Supported but incompletely described'
CONTRADICT='Contradicted or materially overstated'
MISSING='Missing disclosure or contractual topic for later assessment'
CAPABILITY='Product/process capability missing; wording alone cannot implement it'
OUTSIDE='Outside-repo fact or operator decision required'
RESEARCH='Legal applicability or clause choice requiring research/review'
for doc in policy_docs:
 for claim in doc['claims']:
  text=claim['text'];sec=claim['section'];status=INCOMPLETE;fs='infrastructure';refs='db';actual='See complete flow and limits.';follow='Privacy detail and factual verification';material=True
  if not sec and text=='Rora Main':
   status='Nonmaterial UI chrome';fs='visitor';refs='terms privacy';actual='Application title, not policy claim.';follow='Excluded from material clause count';material=False
  elif doc['doc']=='terms':
   if sec=='acceptance-of-terms':
    fs='signup oauth creation calls';refs='consent signup terms';actual='Account completion checkbox and current-version status exist; passive visitor assent is not technically evidenced. Calls are capability-gated. No automatic acceptance of every processing purpose follows.';status=RESEARCH;follow='Assent scope/legal research and durable evidence engineering'
   elif sec=='eligibility':
    fs='age signup waitlist';refs='birthday guard signup birthdayreport';actual='Terms minimum16; current final schemas validate exact DOB, server pending signup precedes age gate; no guardian permission/age assurance flow. Availability/market exclusions outside repo.';status=CAPABILITY if '16' in text else RESEARCH;follow='Audience/guardian decision, release alignment and legal review'
   elif sec=='accounts-and-security':
    fs='session profile moderation';refs='security identity guard';actual='Passwords, identity edits, session revocation and moderation restrictions exist. Accurate/nonimpersonating details and nonsharing are user obligations, not verified compliance.';status=RESEARCH if 'responsible' in text or 'share your password' in text else INCOMPLETE;follow='Account obligations and support/security procedure review'
   elif sec=='user-content':
    fs='maincontent publishing media creation ownership seed';refs='terms verse upload planner';actual='Users author/upload content; typed works, generated scaffold, hosted originals, moderation and derived vectors exist. Code does not determine legal ownership, license duration/scope or source-license sufficiency.';status=RESEARCH if ('ownership' in text or 'rights' in text or 'responsible' in text) else INCOMPLETE;follow='Content/AI/third-party asset license and owner-member relationship decisions'
   elif sec=='community-rules-and-prohibited-conduct':
    fs='moderation admin mainmsg versemsg';refs='moderation reports appeals guard';actual='Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.';status=RESEARCH if 'Prohibited conduct' not in text and 'We may remove' not in text else INCOMPLETE;follow='Conduct/copyright/automation rules, moderation/appeal detail and legal review'
   elif sec=='messaging-calls-and-real-time-features':
    fs='mainmsg versemsg calls presence';refs='messages calls realtime subjects';actual='Messages/realtime persist/process data; calls require provider configuration. Private content accessible to scoped systems/staff; public Main attachment discrepancy. Technical connection data exists but legal basis cannot be inferred from contractual consent wording.';status=RESEARCH if 'consent' in text else INCOMPLETE;follow='Messaging/media/provider details and lawful-basis/consent research'
   elif sec=='third-party-services':
    fs='external oauth aicost connectors infrastructure';refs='giphy passport runtime infra';actual='Providers used or conditionally available include more than OAuth/GIF/email/media: AI, hosted embeddings/CDN and optional connectors. Responsibility disclaimer is a legal choice.';status=RESEARCH if 'not responsible' in text else INCOMPLETE;follow='Provider descriptions and third-party limitation review'
   elif sec=='privacy':
    fs='signup oauth';refs='consent versions privacy';actual='Policy links and separate acceptedPrivacyVersion timestamp exist, but one combined checkbox; acceptance is not proof every processing operation uses consent.';status=RESEARCH;follow='Separate Terms assent/privacy notice/optional consent concepts'
   elif sec=='beta-disclaimer':
    fs='creation personadelete calls';refs='terms translation verse';actual='Beta availability/failure/deprecation and lifecycle paths exist; local backup exhortation is not an implemented personal-data export or promised platform backup service.';status=RESEARCH;follow='Review beta/data-loss/backup expectations and available exports'
   elif sec=='termination':
    fs='deletion ownership moderation';refs='delete guard appeals';actual='Stop use, suspension/ban and self-service deletion are different.30day hold, owner blockers/force dormancy, retained communities/copies and appeal eligibility matter.';status=INCOMPLETE;follow='Exit/community continuity/termination detail and procedure review'
   elif sec in ('disclaimers','limitation-of-liability'):
    fs='commercial';refs='terms';actual='As-is/warranty exclusions and liability cap greater of USD100 or12months paid are existing drafted provisions. No technical evidence establishes enforceability or business suitability.';status=RESEARCH;follow='Verify entity/markets/commercial model and obtain applicable-law review; no new cap inferred'
   elif sec=='changes-to-these-terms':
    fs='signup oauth';refs='versions consent';actual='Version comparison and UI reacceptance can require acknowledgment; no append-only policy/acceptance history or comprehensive material-change outbound notice process established.';status=CAPABILITY;follow='Material notice/reacceptance/change archive procedure and engineering'
   elif sec=='contact':
    fs='support visitor';refs='browser terms';actual='Working business-domain mailbox differs from historical deployed personal-domain contact (redacted in packet). Mailbox owner, monitoring and legal entity unverified.';status=OUTSIDE;follow='Confirm public legal contact, operator identity and handling process'
  else:
   if sec=='overview':
    fs='visitor media mainmsg';refs='privacy upload browser';actual='Minimization/media-leakage language is qualified intent; server raw originals, public DM bytes and remote browser requests prevent broad assurances. Organizational minimization assessment outside code.';status=INCOMPLETE
   elif sec=='information-we-collect':
    if 'Account information' in text:fs='signup age oauth';refs='signup birthday db';actual='Local clause adds exact DOB and nonpublic intent; server keeps pending hashes/codes/OAuth and account identity. Committed/deployed clause omits DOB.'
    elif 'Profile information' in text:fs='profile connectors';refs='profiles identity';actual='Profiles/personas/linked accounts/relationships/settings and visibility defaults exceed photo/banner/bio examples.'
    elif 'Content you create' in text:fs='maincontent mainmsg versemsg publishing support';refs='subjects verse messages';actual='Content includes typed works, resources, comments, reports and information about nonusers; bodies/media accessible to automated moderation/staff by scope.'
    elif 'Usage/device' in text:fs='aesthetic hubsignals observer session';refs='verse events observer server synthetic';actual='Linked impressions/interactions/search queries, taste vectors/labels and operational AI exceed basic logs/device description; logs may retain full headers/query.'
    else:fs='visitor signup session';refs='register server browser';actual='Session/XSRF plus local/session draft tokens, searches, composer and navigation state need a similar-technologies inventory.'
   elif sec=='how-we-use-information':
    if 'Secure' in text:fs='moderation session admin';refs='moderation security ratelimit';actual='Anti-abuse/rate/code/auth/moderation exist; automated safety decisions and staff evidence use need explanation.'
    elif 'minimum age' in text:fs='age';refs='birthday guard birthdayreport';actual='Current exact-date validation supports stated use at final completion; deployment/global/pre-account limits remain.'
    elif 'performance' in text:fs='observer aicost';refs='observer observerai runtime';actual='Telemetry/probes and routed AI infrastructure diagnosis support purpose; provider transfer and retention omitted.'
    elif 'transactional emails' in text:fs='signup session presence';refs='email digest runtime';actual='Verification/security sender exists; live selected mode log; optional opt-in count digest and waitlist contact intentions separate.'
    else:fs='creation aesthetic hubsignals embedding';refs='planner events verse embed';actual='Core operation supported; recommendation/semantic profiling, AI creation/naming, moderation and optional connector purposes materially omitted.'
   elif sec=='how-we-share-information':
    if 'required by law' in text:fs='moderation support admin';refs='reports feedback';actual='No disclosure-to-authority/legal-request workflow or actual disclosures inspected. Safety data/case records exist.';status=OUTSIDE;follow='Owner incident/legal-request practices and applicable-law research'
    elif 'only as needed' in text:fs='aicost seed observer visitor';refs='runtime provider observer browser';actual='Operational providers include AI and fonts/remote media; necessity for each disclosure is an operator/legal assessment, not established by existence of an integration.';status=OUTSIDE
    elif 'hosting' in text:fs='infrastructure';refs='infra db';actual='OVH self-hosted data, Railway workers/app, Vercel, Cloudflare/Tailscale roles; old managed/backup copies. Contracted regions unknown.'
    elif 'Email delivery' in text:fs='session presence';refs='email runtime';actual='Resend path exists, selected mode log; provider tracking/bounce/retention and live config unresolved.'
    elif 'OAuth providers' in text:fs='oauth connectors';refs='passport spotify';actual='Optional Google/Discord scopes; connector imports and profile privacy require detail.'
    elif 'Real-time' in text:fs='calls';refs='calls synthetic';actual='LiveKit capability; current deployed account/host enablement unknown.'
    else:fs='external';refs='giphy';actual='Giphy server search proxy; selected media URLs load remotely; Tenor metadata accepted does not prove active search provider.'
   elif sec=='third-party-content-and-embedded-media':
    fs='external media visitor embedding';refs='giphy upload browser embed';actual='Direct remote media/fonts expose browser request metadata; some search/backend/media gateway proxy paths exist. Proxy does not cover every image/provider or remove originals metadata.';status=SUPPORTED if 'Some user content' in text else INCOMPLETE
   elif sec=='cookies-and-similar-technologies':
    fs='visitor signup session';refs='server register oauthui browser';actual='Authentication/security cookies supported; complete local/session/history inventory includes sensitive draft data and behavior caches. Browser settings can break login but do not erase server events.';status=SUPPORTED if 'control cookies' in text else INCOMPLETE
   elif sec=='data-retention':
    fs='deletion aesthetic observer infrastructure';refs='server runtime manifest infra';actual='Category-specific configured lifetimes differ; some jobs observed, others schedule unknown; raw histories/buckets/audit/migration/backup copies lack demonstrated universal purge. Nulled references are not proven anonymous.';status=INCOMPLETE;follow='Retention schedule, operation proof, erasure engineering and policy specificity'
   elif sec=='security':
    fs='session admin media infrastructure';refs='server privsession infra synthetic';actual='HTTPS/access checks/RLS/monitoring implemented; service-role/operator access remains. At-rest encryption and E2EE not proven; public attachment/log risks require action. Reasonableness is not certified.';status=INCOMPLETE;follow='Remediate confirmed issues and assess security representations'
   elif sec=='your-choices-and-rights':
    if 'update profile' in text:fs='profile age';refs='identity profiles birthdayservice';actual='Ordinary profile edits supported; exact-DOB correction absent from null-only completion.';status=SUPPORTED
    elif 'account deletion' in text:fs='deletion';refs='delete privacy';actual='Self-service request/hold/cancel with owner blockers and force dormancy now exists; manual-only beta description is stale and full erasure unproven.';status=CONTRADICT;follow='Update actual workflow and engineering/process limits'
    else:fs='support deletion';refs='feedback delete';actual='Location-dependent rights are a legal question; comprehensive access/export/correction/objection case process not found. Contact route alone does not implement statutory handling.';status=CAPABILITY;follow='Rights applicability research plus owner process/tooling'
   elif sec=='children-s-privacy':
    fs='age signup waitlist';refs='signup guard birthday birthdayreport';actual='Audience intent under16 excluded in Terms; self-declared final DOB checks current tree only. Pre-age pending collection and waitlist lack hard age check; no automatic underage report/erasure procedure proved.';status=OUTSIDE;follow='Audience/knowledge/manual response facts, age release and legal review'
   elif sec=='changes-to-this-policy':
    fs='signup oauth visitor';refs='versions consent browser';actual='Date/version and in-app comparison exist; rendered production remains old; material notification/reacceptance/history is not complete universal evidence.';status=CAPABILITY;follow='Release/notice/acceptance procedure and testing'
   elif sec=='contact':
    fs='support visitor';refs='privacy browser';actual='Working business contact differs from deployed historical personal contact. Mailbox monitoring/legal operator facts unresolved.';status=OUTSIDE;follow='Owner contact/process confirmation'
  claim_matrix.append({**claim,'document_id':doc['id'],'material':material,'status':status,'actual_practice':actual,'processing_flow_ids':['FL-'+x for x in fs.split()],'evidence_ids':[E[x] for x in refs.split()],'follow_up':follow})

omissions=[]
for key,topic,fs,track in [
 ('01','Operating entity, business/public contact and market scope','visitor support','Owner facts + legal applicability'),
 ('02','Pre-account/waitlist/rejected signup and exact DOB/correction','signup waitlist age','Privacy + notice + engineering'),
 ('03','Linked personas, audience defaults, nonuser information and social graph','profile ownership maincontent','Privacy + Terms'),
 ('04','Public/restricted bytes, private-message processing and original metadata','media mainmsg versemsg','Engineering + Privacy + upload notice'),
 ('05','Public creation visuals despite restricted Verse','creation media','Product decision + notice'),
 ('06','Raw interaction/search history, inferred interests/vectors and ranking explanations','hubsignals aesthetic signals','Privacy + personalization engineering'),
 ('07','Distinct opt-out/reset collection, calculation, use and erasure semantics','aesthetic hubsignals','Engineering + settings notice'),
 ('08','AI planning/naming, operational diagnosis, Vision and hosted embeddings','creation seed observer embedding aicost','Privacy + AI/input notices + provider research'),
 ('09','Provider account regions/retention/training/contracts and cross-border arrangements','aicost infrastructure','Owner/vendor facts + legal research'),
 ('10','Cookies/local/session/history keys, draft secrets and browser privacy choices','visitor signup oauth','Cookie notice + engineering'),
 ('11','Staff/owner/scoped-support/automated moderation roles and appeals','moderation support admin','Privacy + Terms + procedure'),
 ('12','Per-category retention, jobs, error/retry behavior and archive/backup copies','deletion infrastructure observer','Operations/engineering + Privacy'),
 ('13','Account versus persona/content/community exit and ownerless continuation','deletion personadelete ownership','Terms + Privacy + exit notices'),
 ('14','Access/export/DOB correction/objection and identity/response workflow','support age deletion','Process/tooling + researched rights'),
 ('15','Guardian/eligibility collection timing and knowledge response','age signup waitlist','Owner + legal research + engineering'),
 ('16','Content license duration/scope, member ownership, redistribution and AI derivatives','publishing seed creation ownership','Terms + operator license decisions'),
 ('17','Copyright complaint procedure, permissions for third-party assets and takedown disputes','seed moderation publishing','Legal research + manual procedure'),
 ('18','Backer entitlements, reservations/referrals, optional ads and future commercialization','commercial ownership','Terms + operator plans; no checkout/price promise inferred'),
 ('19','Material changes, durable version/acceptance history and notices','signup oauth','Engineering + policy maintenance'),
 ('20','Optional connectors/calls, scope/revocation/recording and release state','connectors calls','Product/provider facts + Privacy/Terms'),
 ('21','Availability, exports and shutdown/restore behavior for community content','ownership personadelete','Terms + operations'),
 ('22','Dispute/governing-law/liability/warranty/indemnity choices','commercial','Legal research; no invented clauses')]:
 omissions.append({'id':'OM-'+key,'topic':topic,'status':MISSING,'processing_flow_ids':['FL-'+x for x in fs.split()],'evidence_ids':fe(fs),'follow_up_track':track})

legal=[]
for doc in policy_docs:
 legal.append({**doc,'claims':[c['id'] for c in doc['claims']],'implementation_state':'current working draft' if doc['version']=='working_tree' else 'committed checkpoint','environment':doc['version'],'version_date':('2026-09-05' if doc['doc']=='privacy' and doc['version']=='working_tree' else '2026-03-12'),'snapshot_file':doc['doc']+'-'+doc['version']+'-extracted.txt','evidence_ids':[E['terms' if doc['doc']=='terms' else 'privacy'],E['versions']]})
legal.append({'id':'LEGAL-acceptance','implementation_state':'source-exposed, production release mismatch','versions_source':'backend-logic/roraArch/contracts/legalPolicy.js','ui_wording':'I agree to the Terms of Service and Privacy Policy.','timing':'Final profile completion (password/OAuth); one checkbox false by default, restored drafts can preserve a previous local choice. Existing users see version-status flow.','stored_fields':['rora_main_settings.settings.legal.acceptedTermsVersion','rora_main_settings.settings.legal.acceptedTermsAt','rora_main_settings.settings.legal.acceptedPrivacyVersion','rora_main_settings.settings.legal.acceptedPrivacyAt'],'server_behavior':'Final schemas require acceptedTerms===true and acceptedPrivacy===true. acceptLegalDocuments stamps current versions/time for authenticated account; request-specific version/hash not recorded. Persistence failures in account completion are caught, latest settings overwrite prior values.','optional_consent':'No cookie-choice or guardian permission workflow found. Terms/privacy acceptance is not evidence that all processing relies on consent.','evidence_ids':[E[x] for x in ['consent','signup','register','oauthui','versions']],'processing_flow_ids':['FL-signup','FL-oauth','FL-age']})
legal.append({'id':'LEGAL-production','implementation_state':'production observed','public_routes':['https://rorasocial.com/terms','https://rorasocial.com/privacy','https://landing.rorasocial.com','https://join.rorasocial.com'],'snapshots':['production-terms.txt','production-privacy.txt','local-terms.txt','local-privacy.txt'],'release_facts':'Public rendered Privacy still March12 versus local Sep5 DOB text/business contact; local legal-reader redesign and landing refinement must not be treated as deployed.','evidence_ids':[E['browser'],E['birthdayreport'],E['legalreport'],E['landingreport']]})
E['shapes']=ev('shapes',str(OUT.relative_to(ROOT)/'source-payload-shapes.json'),None,'Static nested field catalogue; literal values omitted','direct static extraction','current working tree')
E['digestcontext']=ev('digestcontext','docs/reports/product-context/rora-design-context-digest.md',None,'Dated product context; not proof concurrent changes deployed','documented intent','documented checkpoint')
for d in elements:
 if d['id'].startswith('DE-shape-'):d['evidence_ids']=[E['shapes']]
# Reconcile broad discovery candidates; SDK/example/import alone is not an active recipient.
destination_map={
 'accounts.spotify.com':'spotify','api.spotify.com':'spotify','vision.googleapis.com':'vision','accounts.google.com':'googleoauth','discord.com':'discord','api.openverse.org':'openverse','api.resend.com':'resend','api.giphy.com':'giphy','api.pexels.com':'pexels','www.pexels.com':'pexels','fonts.googleapis.com':'googlefonts','cdn.discordapp.com':'discord','i.pinimg.com':'remotecontent','images.unsplash.com':'remotecontent','api.cloudflare.com':'cloudflare','backboard.railway.com':'railway','api.tailscale.com':'tailscale'}
destinations=[]
for host,refs in discovery['external_destinations'].items():
 rid=destination_map.get(host)
 if rid:disposition='Mapped recipient; activation condition in REC record'
 elif host in ('rorasocial.com','api.rorasocial.com','join.rorasocial.com'):disposition='First-party product host; hosting roles separately mapped'
 elif host in ('ntfy.sh',):disposition='Operational alert/script destination candidate; active use/payload/hosting setting not established, outside source runtime proof'
 elif host in ('twitter.com','www.reddit.com'):disposition='External share/navigation link; not evidence of embedded tracking SDK'
 elif host in ('www.w3.org','react.dev','reactrouter.com','github.com'):disposition='Namespace/documentation/source link candidate; no active user-data integration established'
 else:disposition='Example/placeholder/legacy origin candidate; not an active recipient based only on literal'
 destinations.append({'host':host,'recipient_id':'REC-'+rid if rid else None,'disposition':disposition,'source_reference_candidates':refs})
for host,rid in [('api.openai.com','openai'),('api.anthropic.com','anthropic'),('fonts.gstatic.com','googlefonts')]:
 destinations.append({'host':host,'recipient_id':'REC-'+rid,'disposition':'Added from traced adapters/browser; absent from initial literal-host discovery','evidence_ids':fe('aicost visitor')})

representations=[]
for key,where,statement,actual,status,fs,refs in [
 ('01','Deployed landing','There’s no single public timeline, no algorithm pushing content at you.','Ranked Verse recommendations and aesthetic feed/taste mechanisms exist. Broad no-algorithm wording is materially overstated. Local replacement describes scoped Main feed differently.',CONTRADICT,'hubsignals aesthetic','browser events verse'),
 ('02','Deployed landing','You have full control; completely closed to outsiders.','Owner access controls are scoped, public creation images/DM bytes differ, staff systems/host retain authority. Broad confidentiality/absolute owner-control reading unsupported.',INCOMPLETE,'ownership creation media admin','browser translation messages controlplane'),
 ('03','Deployed landing','Free to join/use/create/join Verses; transparent if that changes.','No runtime checkout/payment pipeline found in searched roots; current free representation observed. No promise free forever. Commercial plan and price-change procedure owner facts.',OUTSIDE,'commercial','browser backer'),
 ('04','Current local landing','Rora suggests places rather than posts, explains why, and lets you switch any of that off.','Main Verse recommendation controls/explanations exist; scope matters because aesthetics ranks content and raw event collection can continue after selected opt-outs.',INCOMPLETE,'hubsignals aesthetic','browser events verse settings'),
 ('05','Current local landing','Invite only, unlisted or public; unlisted reachable by address without being listed.','Directionally aligned distinct access/discovery states; file/identity-publication scope and staff access need separate notices.',INCOMPLETE,'ownership media creation','browser verse translation'),
 ('06','Current local landing','Rora prepares structure, appearance and framing; you add posts/works/images/conversations.','Text brief AI planning and bounded scaffold match current creation path; model-generated naming and inferred labels are separate.',SUPPORTED,'creation seed','browser planner provider'),
 ('07','Current local landing','Separate name/image/bio for every Verse; each place sees the version you set up.','Persona customization implemented but remains linked to main account internally; visibility defaults and public projections govern.',INCOMPLETE,'profile','browser profiles verse'),
 ('08','Signup birthday field','16+ · Not public; your birthday stays off your public profile.','Exact date is not ordinary session/public projection; staff/database still store it. Current final validation/local release caveat and null-only correction apply.',INCOMPLETE,'age signup','birthdayservice synthetic birthdayreport'),
 ('09','Signup/OAuth checkbox','I agree to the Terms of Service and Privacy Policy.','False default with draft restore; final schema requires two booleans. Server version stamping/persistence failure/history gaps.',INCOMPLETE,'signup oauth','register oauthui consent signup'),
 ('10','Aesthetic settings','Learn from what I do here; Start my taste over; save search history.','Selected read/reset/named-history behavior exists; independent learning and query-copy writers remain.',CONTRADICT,'aesthetic','verse'),
 ('11','Waitlist','Leave your email first. Add the rest only if you want to.','Email required; name/Instagram/reason optional; no account/age or policy acceptance gate on endpoint. Launch-notification intention needs retention/use process.',INCOMPLETE,'waitlist','waitlist browser'),
 ('12','Email templates/digest','Verification/security code messages and optional unread digest.','Templates transmit code/transactional content; digest count groups only, opt-in; actual selected sender log mode and scheduling/tracking outside confirmation.',INCOMPLETE,'session presence','email digest runtime')]:
 representations.append({'id':'REP-'+key,'surface':where,'statement_or_description':statement,'actual_practice':actual,'status':status,'processing_flow_ids':['FL-'+x for x in fs.split()],'evidence_ids':[E[x] for x in refs.split()]})
findings.append({'id':'F-19','priority':'P2','title':'Deployed landing’s no-algorithm claim conflicts with ranking','detail':representations[0]['actual_practice'],'processing_flow_ids':['FL-hubsignals','FL-aesthetic','FL-visitor'],'evidence_ids':[E['browser'],E['events'],E['verse']],'follow_up_track':'landing release + representations review','next_verification_or_action':'Align public landing and all recommendation/settings claims with actual scope and opt-out semantics; coordinate with concurrent landing work.','implementation_state':'active/exposed production representation','environment':'production browser observation; source ranking implementation','evidence_strength':'direct observation plus traced implementation','coverage_disposition':'fully traced','resolution_status':'deferred: recon only'})

questions=[
 {'id':'Q-01','priority':'P1','question':'Who operates Rora legally, from what business location, and which public legal/privacy contact should be used?','existing_evidence':'Current local business mailbox differs from deployed historical personal contact; no entity verified.','why':'Identifies responsible operator and notice/contact details.','blocks':'Accurate drafting and publication','verification':'Supply registered/person operator name, public business/service address where appropriate, and monitored mailbox owner; no personal location inferred.'},
 {'id':'Q-02','priority':'P1','question':'Which markets are targeted/available, what audience/age is intended, and why retain exact DOB?','existing_evidence':'Terms16 and guardian wording; exact-DOB schema/local gate, pending/pre-account collection, no guardian workflow.','why':'Determines applicability research, eligibility/children handling and collection scope.','blocks':'Accurate age/rights/market drafting and publication','verification':'List intended/offered markets and exclusions; choose minimum age/guardian approach and exact-date versus eligibility rationale.'},
 {'id':'Q-03','priority':'P1','question':'Which deployed provider accounts, regions, contracts and retention/training/tracking settings actually apply?','existing_evidence':'Active OpenAI/Anthropic ledger routes; OVH/Railway/Vercel/Cloudflare/Tailscale documented; Resend log mode; optional integrations unresolved.','why':'Cannot promise regions, processor status, transfer safeguards, no training or short retention from code.','blocks':'Accurate vendor/transfer disclosures; some deployment choices','verification':'Read-only export/screenshot of per-service region and account setting names, applicable DPAs/contracts and options for AI, mail, media/calls/connectors; redact credentials.'},
 {'id':'Q-04','priority':'P1','question':'What are the real backup, old-project, mailbox/download and log retention/erasure practices?','existing_evidence':'16 migration copies, old managed project, stopped WSL volumes, dated OVH backups; logging risk and no complete copy erasure.','why':'Determines actual retention/deletion statements and necessary operational work.','blocks':'Accurate retention drafting and reliable deletion promises','verification':'Owner-run inventory of copy category, host, responsible person, rotation period, deletion trigger, access and restore-erasure reconciliation; do not send user contents.'},
 {'id':'Q-05','priority':'P1','question':'What is the intended behavior of learning/search/reset controls and private attachments?','existing_evidence':'Independent learning writers/search copies; public Main attachments and creation visuals.','why':'Some expectations require engineering changes before notices can truthfully describe them.','blocks':'Affected promises/publication if implementation is to be represented as corrected','verification':'Approve control semantics by collection/calculation/use/display/history dimension and public-vs-private byte policy; later isolated tests implement that decision.'},
 {'id':'Q-06','priority':'P1','question':'Who handles data requests, underage reports, incidents, moderation/copyright complaints and staff access?','existing_evidence':'Contact/case/appeal routes and scoped support exist; broad export/DOB-correction/SLA/manual process absent from evidence.','why':'A notice cannot create an operational capability or confirm actual offline conduct.','blocks':'Accurate procedures/rights disclosures and publication','verification':'Provide responsible role, identity-check workflow, response tracking, authorized staff/contractors and escalation/deletion/incident steps without case contents.'},
 {'id':'Q-07','priority':'P2','question':'What permissions should Rora and Verse owners have over member content, AI inputs/derivatives and community continuation?','existing_evidence':'Existing broad operating/improving license; owner/member separation, generated scaffold, public works, ownerless dormancy and imported seed assets.','why':'Code does not determine license or ownership obligations.','blocks':'Substantive Terms drafting','verification':'Decide hosting/display/technical transformation, promotion/republication, AI input eligibility, post-exit license duration and ownership-transfer/shutdown expectations; legal research then reviews choices.'},
 {'id':'Q-08','priority':'P2','question':'What are the commercial plans and contractual dispute/risk choices?','existing_evidence':'No checkout found; public currently-free statement, backer permanent ad-toggle/cap and reservations/referrals; existing USD100/12months cap.','why':'Pricing/refunds, promotions and legal clauses must reflect actual plans and applicable law.','blocks':'Commercial/dispute clauses; optional future features can remain out of scope','verification':'Confirm paid/donation/ads/subscription plans and backer promises; give counsel/researcher jurisdiction and dispute/liability preferences, without importing another service’s terms.'},
 {'id':'Q-09','priority':'P2','question':'Which release should the updated policies describe, and what is the material-change notice/acceptance plan?','existing_evidence':'Committed HEAD/public pages versus dirty age/legal/landing variants and latest-only consent stamps.','why':'Policy content/date/links and actual feature enforcement must agree.','blocks':'Publication coordination','verification':'Choose approved feature release and effective date, old-version archive, reacceptance/decline behavior and in-app/email notice responsibility.'}
]

coverage=[]
def gap(key,scope,disposition,detail,step,refs):
 coverage.append({'id':'G-'+key,'scope':scope,'coverage_disposition':disposition,'detail':detail,'next_verification':step,'evidence_ids':[E[x] for x in refs.split()]})
gap('01','Database metadata','fully enumerated; processing partly traced','261 relations/2977 columns/253FK/162policies/33triggers/293routines/3buckets;190 public,16 migration,55 framework. No actual row bodies.','Resolve per-container partly-traced purposes and deployment writers before asserting every table active.','db')
gap('02','Structured payloads','partly traced',str(shapes['inspected_files'])+' JS/TS files parsed; '+str(len(shapes['shapes']))+' object shape candidates, zero parse gaps. Fields/spreads enumerated; imports/computed keys/JSON passthrough and Python dicts require flow envelope, not false exhaustive content claims.','Use path/line catalogue for any later specific field-level change; no literal values included.','shapes embed')
gap('03','Runtime and provider enablement','partly traced','Read-only selected DB and public browser verified; no production business action or paid call. Local env booleans cannot prove deployed optional services.','Inspect deployed per-service config/provider account read-only after owner facts.','runtime browser synthetic')
gap('04','User records/security exploits','excluded with concrete reason','No private messages, birthdates, raw logs/HAR, tokens, object contents or user account actions needed for factual recon.','Later synthetic fixtures can prove authority/erasure; never probe another person’s files.','brief synthetic')
gap('05','Provider contracts/regions/manual conduct','inaccessible/outside repo','DPAs, legal roles, hosting regions, vendor retention/training, staffing/support/offline exports/incidents unknown.','Q-01 through Q-09 bounded owner checklist.','infra runtime')
gap('06','Negative source findings','partly traced within stated scope','No runtime checkout/payment/advert tracker, general user-data export, guardian consent, cookie-choice/GPC/DNT handling, biometric identification, model fine-tuning, IndexedDB/service-worker registration found in searched runtime roots. Plain substring hits in component names/tests do not establish SDK use.','Check provider/hosting injection and offline practices; absence in source is not never collected.','shapes server calls embed')
gap('07','Legacy source/schema mismatch','fully reconciled metadata; lineage partly traced','All live tables assigned; absent literal .from aliases and retained legacy recipes explicitly listed below. Old reports/comments are dated evidence.','Review retired writer reachability only if feature/lifecycle promises depend on it.','db runtime platform')
gap('08','Naming source eligibility','partly traced','Resolved boundary: live post-source view and builder candidates lack post visibility/moderation filters. No actual private payload occurrence read.','Define public/restricted input eligibility and test eligible restricted-post synthetic fixture through provider mock; F-20.','views builder naming')
gap('09','Retention/execution/backups','partly traced','Configured intervals distinguished from observed in-process success; standalone schedule/byte deletion/provider/copy purge and restore reconciliation unproved.','R-series and F-04/F-05/F-14 engineering/owner steps.','runtime manifest infra')
gap('10','Browser/public surfaces','fully traced anonymous observation; authenticated behavior source-traced','Fresh sessions, only GET/HEAD/OPTIONS; seven public/local pages. XSRF cookie observed before login; signup/private/provider state not exercised.','Use isolated authenticated fixtures later; hosting tags outside source unverified.','browser')

# Correct potential over-broad Redis interpretation: ranking/GIF caches observed in memory.
for f in flows:
 if f['id']=='FL-infrastructure':f['transformation_and_downstream_use']=f['transformation_and_downstream_use'].replace('plus cached ranking/invalidation/pubsub','plus realtime pub/sub; ranking/GIF snapshots are separate in-process caches')
for r in recipients:
 if r['id']=='REC-redis':r['data_categories']='rl:* counters may include raw email/IP/user/session; realtime pub/sub envelopes. Ranking/GIF caches are separately in process memory.'

# Field-level disclosure precision: possible flow recipients are not assertions that every
# database column is exposed to all of them. Authentication/birthday fields stay internal.
for d in elements:
 if d['id'].startswith('DE-db-'):
  possible=d.get('recipient_ids',[])
  d['conditional_flow_recipient_ids']=possible
  d['recipient_ids']=['REC-ovh','REC-operator']
  d['recipient_scope']='Primary database/authorized operator boundary only. Conditional flow recipients require the exact API/provider projection in that flow; do not equate the whole row with its public or vendor output.'
  name=d['path'].rsplit('.',1)[-1]
  if re.search('password|secret|token|code_hash|totp|credential|^sid$|birth_date',name):
   d['field_visibility']='Internal security/age data; not an ordinary public profile/content projection or general AI input. Explicitly permitted transient credential/provider exchanges are separate payloads.'
  elif d['storage_container_id'] in ('ST-db-public.session','ST-db-public.pending_signups','ST-db-public.email_verification_codes','ST-db-public.waitlist_signups'):
   d['field_visibility']='Private auth/pre-account record; email/code delivery uses only the constructed mail payload when enabled; no general public read.'
  elif name=='email':d['field_visibility']='Contact/auth address; optional/provider/purpose-specific transfer only, not a default public-profile assertion.'
  else:d['field_visibility']='Audience scoped by the linked flow and per-field projection; internal IDs/state/JSON may not be included in an otherwise public content response.'
 for path,fids in [('aestheticBuilder/discoverEmergentSeeds.js',['FL-seed']),('backend-logic/verseArch/aestheticNaming/aestheticNamingService.js',['FL-seed','FL-aicost'])]:
  if d['id'].startswith('DE-shape-') and d['path'].startswith(path+':'):d['processing_flow_ids']=fids
for f in flows:
 f['source_payload_catalog_refs']=[d['id'] for d in elements if d['id'].startswith('DE-shape-') and f['id'] in d['processing_flow_ids']]
for c in containers:
 if c['id']=='ST-db-public.verse_builder_feature_sources':c['evidence_ids'].append(E['views'])
for r in recipients:
 if r['id']=='REC-openai':r['evidence_ids']+= [E['views'],E['builder'],E['naming']]

counts={'database_relations':len(db['tables']),'database_columns':len(db['columns']),'object_buckets':len(db['buckets']),'storage_containers':len(containers),'data_elements':len(elements),'flows':len(flows),'recipients':len(recipients),'browser_families':len(browser),'policy_clause_rows':len(claim_matrix),'material_policy_clause_rows':sum(c['material'] for c in claim_matrix),'policy_omissions':len(omissions),'public_representations':len(representations),'findings':len(findings),'source_payload_shapes':len(shapes['shapes']),'source_browser_operations':len(discovery['browser_operations']),'route_use_candidates':len(discovery['routes']),'literal_table_names':len(discovery['table_references']),'redis_rate_limit_candidates':len(discovery['redis_operations']),'event_payload_candidates':len(discovery['event_sources']),'source_external_host_candidates':len(discovery['external_destinations'])}
absent_refs=sorted(k for k in discovery['table_references'] if 'public.'+k not in allnames)
reconciliation={'counts':counts,'schema_counts':dict(collections.Counter(t['schema'] for t in db['tables'])),'unassigned_public_business_purpose':classification_unassigned,'source_literal_tables_absent_in_live_public_schema':absent_refs,'route_disposition':'Discovery route/use candidates include duplicate registrations, middleware mounts, scripts and legacy. Indexed to source; not a count of active endpoints. Authority is traced at distinct mechanism level in flows.','event_disposition':'Every discovered event candidate has source path/line; static object fields enumerated in payload catalogue; every material distinct mechanism assigned a flow. Individual reachability of legacy/script candidates not universally asserted.','browser_disposition':'All static operations reconcile to22 key families, including dynamic key helpers, legacy cookie and privileged appearance; generated bundle duplicate removed. Anonymous storage observations do not cover authenticated writes.','deletion_disposition':'Every manifest target/column and direct-user FK preserved in synthetic-verification.json; remaining FKs/triggers in metadata; missing manifest classes explicitly9, not9 proven survivors.','destination_reconciliation':destinations}
write('coverage-reconciliation.json',reconciliation)
write('policy-claim-matrix.json',claim_matrix)
write('policy-omissions-and-representations.json',{'omissions':omissions,'representations':representations})
metadata={'schema_version':'1.0','purpose':'Factual Privacy/ToS reconnaissance; no replacement drafting or legal compliance certification','branch':start['branch'],'head':start['head'],'audit_started_utc':start['audit_started_utc'],'assembled_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'snapshot':'Current dirty tree + committed HEAD + explicitly timed DB/browser observations; no blanket deployed-tree equivalence','methods':['Read-only SQL transaction with metadata/config/aggregate queries','Static source/schema/registration/writer/reader tracing','Babel field-shape extraction without executing application modules','Fresh anonymous GET-only browser observations','Pure synthetic birthday/session/request-serializer and saved-schema manifest checks'],'counts':counts,'personal_data_handling':'No user record values, private message bodies, DOBs, tokens, raw HAR/logs or hidden admin URLs in packet. Historical personal-domain public contact is the sole policy-content redaction. Synthetic verification stores only pass/fail and metadata.','limitations':'Provider contracts/config/regions, manual conduct and full lifecycle execution remain bounded gaps. All findings deferred; no application/runtime/policy edits authorized in this phase.'}
packet={'audit_metadata':metadata,'systems':systems,'storage_containers':containers,'data_elements':elements,'processing_flows':flows,'recipients':recipients,'browser_storage':browser,'retention_rules':retention,'user_controls':controls,'legal_documents_and_acceptance':legal,'findings':findings,'evidence':evidence,'coverage_and_gaps':coverage,'policy_claim_matrix':claim_matrix,'policy_omissions':omissions,'public_representations':representations,'owner_questions':questions,'coverage_reconciliation':reconciliation}
write('rora-data-processing-inventory.json',packet)
# Human report and implementation handoff.
def esc(s):return str(s).replace('|','\\|').replace('\n','<br>')
def table(head,rows):return '| '+' | '.join(head)+' |\n| '+' | '.join(['---']*len(head))+' |\n'+''.join('| '+' | '.join(esc(c) for c in row)+' |\n' for row in rows)+'\n'
def anchor(e):return f"[{e['path']}](../../../{e['path']}):{e['line']}"
def ids(xs):return ', '.join(xs)
report=f'''# Rora Privacy / Terms factual reconnaissance

Phase 1 • 6 September 2026 • branch `{start['branch']}` • HEAD `{start['head']}`

This packet is the factual foundation for later policy/legal research and an implementation brief. It does **not** draft replacement policies, decide applicable law, certify compliance, or repair/deploy the issues it identifies. All product, legal, runtime, schema and deployment files were left untouched by this audit. Supporting collection and validation scripts are confined to this directory.

## Start here

Rora collects more than account details and posts. Its current source processes pending signup credentials and verification data, exact birthdays in the new onboarding work, linked Verse personas and relationships, plaintext conversations, public and restricted media, event/search histories, inferred taste vectors and labels, moderation/support cases, and substantial operational telemetry. Some of this reaches external providers through AI, email, OAuth, media fetching or optional connectors. A self-hosted Supabase database does not remove the hosting/provider relationships.

The most consequential findings are public storage for Main DM attachments (F-01), authentication material potentially retained by the request logger (F-02), learning/search preferences that do not control every writer/history copy (F-03), and incomplete proof of deletion across database/object/log/backup/migration copies (F-04/F-05). The aesthetic naming path lacks an enforced public-post eligibility boundary, although actual private transmission was not observed (F-20). The exact-birthday/schema/frontend/backend/policy release states differ (F-06). AI and inferred data require much more explicit assessment than the current policies provide (F-07). The deployed landing has a broad no-algorithm claim contradicted by the ranking implementation (F-19).

The inventory accounts for **{counts['database_relations']} live relations, {counts['database_columns']} columns, {counts['object_buckets']} buckets, {counts['flows']} distinct processing mechanisms, {counts['recipients']} technical recipients and {counts['browser_families']} browser-storage families**. It names nested fields through {counts['source_payload_shapes']} static object shapes, while clearly marking unresolved spreads, arbitrary content and legacy/script reachability. Metadata existence is never treated as proof that a feature actively collects a field.

Use [the JSON inventory](rora-data-processing-inventory.json) for stable IDs and per-column/source-shape detail, [the implementation handoff](rora-legal-update-handoff.md) for the later execution agent, and the flow/retention/claim matrices below for human review. [Coverage reconciliation](coverage-reconciliation.json) records counts, candidates and exclusions.

## Checkpoint, methods and release boundaries

Audit start: `{start['audit_started_utc']}`. The original [checkpoint](checkpoint-start.json) records the branch/HEAD, complete porcelain status and SHA256 values for 2,213 material files. There were 436 pre-existing status entries, including auth/birthday/legal work, landing source/assets/build outputs and reports. These changes belong to the existing work and were not reset, overwritten or rebuilt. The final [checkpoint comparison](checkpoint-end.json) and [verification record](packet-verification.json) state any concurrent differences precisely.

Evidence dimensions are separate in the JSON: implementation state (active/exposed, conditional/disabled, foundation, legacy, absent within scope), environment (dirty tree/HEAD/local runtime/production/provider configuration), strength (direct observation/traced implementation/documented intent/inference/unknown), and coverage (fully/partly traced/outside repo/excluded). A source assertion, a comment and a prior production report have different evidentiary weight. “Fully traced” for a flow means the mechanism’s inputs/authority/transformation/storage/recipients/lifecycle have been followed in source; it is not an end-to-end production test of every branch.

Read-only SQL used the already configured backend database connection, explicit `BEGIN READ ONLY`, bounded statements and rollback; no app was booted. [Metadata](database-metadata.json) includes schemas, all discovered columns/FKs/policies/triggers/routine identities/publications and bucket flags. [Runtime facts](runtime-facts.json) contain only selected nonsecret settings, aggregate job/AI/expiry counts and selected lifecycle function definitions. No user account/content rows, birthdays, message bodies, session values, object names or files were sampled. The September 3 [cutover closeout](../../../docs/reports/infrastructure/post-cutover-closeout-and-certification.md) documents OVH authority and the local env switch; that corroborates, but does not provider-certify, the connection’s production identity.

Fresh isolated browsers loaded public Terms, Privacy, landing and waitlist plus existing local legal/landing servers. Only GET/HEAD/OPTIONS were permitted; no signup, login, code, invitation, publishing, deletion, moderation, payment or paid AI call was submitted. Existing servers were not started/stopped. Browser artifacts retain host/resource/query-key/cookie-attribute/storage-key metadata, not HARs or values. XSRF-TOKEN was observed before login on api.rorasocial.com (Secure, readable, SameSite=None, path/, session lifetime). App/old landing/waitlist requested Google Fonts; the new local landing used local assets and a motion session key.

The prior September 5 product report ties public deployed SHA to this HEAD. Today’s public legal/browser content is directly observed, but the attempted health fetch was unsuccessful and today’s backend deployed SHA was not independently recertified. Exact-date schema existence is directly observed; current dirty birthday enforcement and redesigned legal/landing sources must not silently inherit the earlier deployed-SHA claim. Local frontend legal loads also contacted the production API anonymously; that does not establish a local backend or a new deployment.

Static AST extraction parsed 1,730 JS/TS files with zero parse failures; 4,753 object candidates are names/types/references only. The companion discovery index preserves source locators, with raw matching lines and generated-distribution duplicates removed. Python worker inputs/outputs were traced manually. Operational scripts, constants, views and SQL were followed beyond literal `.from` matches. Synthetic pure checks verified calendar-age boundaries and DOB omission from session payload; the installed request serializer preserved synthetic query/cookie/authorization markers. These are safe concrete verification, not proof of completed deletion or provider behavior.

## Current documents, dates and acceptance

'''
if (OUT/'checkpoint-end.json').exists():
 ce=load('checkpoint-end.json')
 paths=[x['path'] for x in ce['changed_baseline_material_files']]
 report+='**Concurrent-work refresh:** '+str(len(paths))+' baseline material files changed while this audit was running, all in landing source/tests/README or its report/evidence area. The current landing report and changed source components were re-read; no new network/persistence mechanism was found in those components, and the key access/AI/persona/suggestion representations above were rechecked. Static extraction and anonymous browser observations were refreshed. New screenshots and dist assets in git status belong to the concurrent landing work; this audit did not build them. Exact paths/hashes are in checkpoint-end.json.\n\n'
 report+='Changed material paths: '+', '.join('`'+x+'`' for x in paths)+'.\n\n'
report+=table(['Variant','Source / route','Observed date/content','Release evidence'],[
 ('Working Terms','rora-frontend/src/pages/TermsOfService.jsx; /terms','2026-03-12;14 sections; business-domain contact; new reader/navigation','E-terms/E-legalreport; dirty tree'),
 ('Working Privacy','rora-frontend/src/pages/PrivacyPolicy.jsx; /privacy','2026-09-05;12 sections; DOB/age additions; business-domain contact','E-privacy/E-birthdayreport; dirty tree'),
 ('Committed Terms/Privacy','HEAD sources; extracted UTF8 snapshots','March12; old layout/contact; Privacy lacks DOB','HEAD hash and policy-claims.json'),
 ('Production Terms/Privacy','https://rorasocial.com/terms and /privacy','200; older rendered content/Privacy March12; historical contact redacted','E-browser; production-terms.txt/production-privacy.txt'),
 ('Canonical versions','backend-logic/roraArch/contracts/legalPolicy.js','Terms2026-03-12; working Privacy2026-09-05; committed Privacy older','E-versions; source value != independent deployed server value'),
 ('Public landing','https://landing.rorasocial.com','Old public design/copy incl no-algorithm/current-free/owner-control claims','E-browser; production-landing.txt'),
 ('Current local landing','existing localhost:4177','New three-recipe examples, public/unlisted/invite-only and scoped suggestion copy','E-browser/E-landingreport; local-landing.txt'),
 ('Waitlist','https://join.rorasocial.com','Public200; required email/optional name, Instagram, reason','E-browser/E-waitlist; public-waitlist.txt')])
report+='''
Complete UTF8 content is preserved in [working Terms](terms-working_tree-extracted.txt), [committed Terms](terms-committed_head-extracted.txt), [working Privacy](privacy-working_tree-extracted.txt), [committed Privacy](privacy-committed_head-extracted.txt), [rendered production Terms](production-terms.txt) and [rendered production Privacy](production-privacy.txt). Only the historical personal-domain public contact has been replaced with a redaction marker. Dates and UI/status chrome are separately mapped; extracted clause text is not a proposed rewrite. There were no additional translated legal documents found in the source/route search.

The final signup/OAuth UI says **“I agree to the Terms of Service and Privacy Policy.”** It is one checkbox, initially false; a restored local draft can preserve a previous choice. Final schemas require `acceptedTerms === true` and `acceptedPrivacy === true`; the server stamps current versions/time in `rora_main_settings.settings.legal`. Exact fields: `acceptedTermsVersion`, `acceptedTermsAt`, `acceptedPrivacyVersion`, `acceptedPrivacyAt`. Settings classify legal values as service-owned. The current authenticated acceptance route uses server-current versions without preserving the client document hash/version as submitted evidence. Latest values replace old acceptance history. Account completion catches persistence failure and can continue, so durable evidence and account creation can diverge. Version comparison powers an in-app required-status flow, but `requireAuth` does not universally reject pending birthday or outdated assent. A link, privacy acknowledgment or Terms acceptance does not demonstrate a lawful basis of consent for all optional processing.

No universal append-only document/acceptance archive, comprehensive material-change delivery record, cookie-choice flow or guardian-permission workflow was established. The later release must coordinate source text, versions, links, notices, acceptance failure behavior and actual feature deployment.

## Systems, recipients and authority

Documented topology: Vercel-facing web surfaces; Railway backend/worker/private bridge processes; OVH self-hosted Supabase Postgres/Storage/service components reached over Tailscale; public media delivery through the Rora gateway/Cloudflare. The old managed Supabase project and retired WSL volumes are retention surfaces rather than current authority. Contracted regions, storage encryption, provider snapshots, staff locations and contracts remain unverified. No exact hidden operational/admin URL or credential is portable in this packet.

'''
report+=table(['System','Implementation state','Scope'],[(s['id']+' '+s['name'],s['implementation_state'],s['scope']) for s in systems])
report+=table(['Recipient ID / technical recipient','What can reach it','Routing / enabled evidence','Location / retention'],[(r['id']+' '+r['name'],r['data_categories'],r['routing_and_condition']+'; '+r['implementation_state'],'Not independently verified; vendor accounts/contracts and edge/log/backup settings needed') for r in recipients])
report+='''
Technical recipient labels are not legal “processor/controller/sale/sharing” conclusions. The actual provider ledger shows current routed successes for OpenAI translation (gpt-5.5-2026-04-23) and naming (gpt-5.4-nano-2026-03-17), and Anthropic Observer tiers (claude-haiku-4-5-20251001, claude-sonnet-5, claude-opus-5). These are saved runtime strings, not current vendor catalog recommendations. Other retained bake-off model groups are historical attempts, not additional active routing rules. All three translation/naming/Observer paths can carry user-linked information despite not generating authored posts. OpenAI adapter `store=false` does not establish provider no-training, zero retention or a particular region. No model weight training/fine-tuning loop was found; embedding inference, interest-profile updates and evaluation datasets are different operations.

The local backend allowlisted env presence check found AI and Redis configuration, but no local OAuth/Resend/Spotify/LiveKit/Vision/Giphy credentials. Live selected DB `email_sender_mode` is `log`, signup mode `public`. This evidence does not inspect the deployed worker/API environment, provider consoles or actual delivery. Therefore optional-service activity remains conditional, while actual retained AI/worker success has direct aggregate evidence.

'''
report+=table(['Data surface','Ordinary recipient/authority','Important limit'],[
 ('Account secrets/exact DOB/internal links','Backend/auth/authorized operator; not normal public session/profile projection','Hashing/encryption of selected credentials does not anonymize a person or encrypt all content'),
 ('Profiles/personas/relationship fields','Per-field audience and block/profile projection','Personas remain linked to main account internally; default public fields and counts matter'),
 ('Main DM text','Thread participants; scoped platform moderation/service/operator paths','Plaintext on server; close/hide is not deletion'),
 ('Main DM attachment bytes','Default public bucket or public local fallback','Possession of URL/reference can bypass member-only row access; F-01'),
 ('Channel Hub private attachments','Membership/channel/domain content authorization; private bucket','Short signed URL lifetime is not object deletion; revoke cannot recall downloads'),
 ('Reader/Showcase public works','Public Verse AND public work; owner author/curator authority','Resources/creation identity images have independent publicity and lifecycle'),
 ('Owner/community analytics','Scoped operational summaries/config/member decisions','A community owner is not blanket controller of all members’ messages or IP'),
 ('Support grants','Owner-approved limited read capabilities/purpose/time','Config may contain authored text; grant expiry not recall; DB operator access separately privileged'),
 ('Moderation cases/appeals/audits','Role/capability-limited platform or scoped owner review','Evidence/text/subject references can survive content removal and ID nulling'),
 ('AI operational context','Bounded credential-redacted telemetry to routed provider','No general guarantee arbitrary strings/IDs cannot identify people')])
report+='''
## End-to-end processing traces

These 32 mechanisms are source-traced unless a saved runtime observation is explicitly attached. Each has stable field/container/recipient/control/retention links in the JSON. Public, restricted and internal payloads are not assumed to share the same projection.

```mermaid
flowchart LR
  Person[Visitor or account holder] --> Browser[Browser requests and local state]
  Browser --> API[Validated API and authority checks]
  API --> DB[(Postgres rows and JSON)]
  API --> Storage[(Public or private objects)]
  API --> Queues[Events and job queues]
  Queues --> Derived[Embeddings, taste and moderation]
  API --> Providers[Conditional OAuth, email and AI providers]
  Derived --> Providers
  DB --> Views[Audience-filtered API and realtime]
  Storage --> Delivery[Domain authorization or public media delivery]
  DB --> Copies[Logs, support evidence and backup copies]
```

'''
for i,f in enumerate(flows,1):
 report+=f"### {i}. {f['id']} — {f['name']}\n\n"
 report+=table(['Trace dimension','Observed/traced behavior'],[
  ('Source/trigger',f['source_and_trigger']),('Inputs and linkage',f['input_envelope']),('Conditions/default/authority',f['collection_conditions']),('Purpose/transformation/readers',f['transformation_and_downstream_use']),('Primary rows and other copies',', '.join(f['table_names']) or 'Transient/browser/host systems; see nonrelational containers'),('Recipients/location',ids(f['recipient_ids'])+'. '+f['location_and_transfer']),('Lifetime/enforcement',f['lifetime']+' '+ids(f['retention_rule_ids'])),('Actual controls',ids(f['user_control_ids'])),('Policy/Terms connection',f['policy_connection']),('State/strength/coverage',f['implementation_state']+'; traced implementation; '+f['coverage_disposition']),('Evidence and limits',ids(f['evidence_ids'])+'. '+f['remaining_copies_or_limits'])])
report+='''
## Retention, exit, deletion and restoration

“Expire,” “hide,” “leave,” “archive,” “discard,” “null an author ID,” and “delete bytes everywhere” are distinct operations. The account workflow is not a general personal-data request process. No actual account/persona/content purge or backup restore was performed for this audit.

```mermaid
flowchart LR
  Request[Authenticated deletion request] --> Eligible[Ownership eligibility]
  Eligible --> Hold[30-day hold and possible cancel]
  Eligible --> Dormant[Force path: community dormancy]
  Hold --> Sweep[Due sweep: schedule not verified]
  Dormant --> Sweep
  Sweep --> Nulls[Null selected actor references]
  Nulls --> Deletes[Delete manifest rows and live dependent trigger]
  Deletes --> Remain[Retained audit JSON, objects, logs and backups need separate handling]
  Deletes --> Fail[Partial failures require reliable retry linkage]
```

The manifest’s “anonymise” disposition means setting a named column to null. It does not inspect or sanitize all nested JSON, free text, subject IDs or attached evidence. Its runtime caller does not invoke the schema-coverage assertion despite a comment saying it runs before every purge. The saved FK comparison found nine direct-user columns outside explicit classification; FK actions/cascades may already handle these, so this is a completeness/retry verification gap, not nine proven leaks. Final `rora` removal is withheld on earlier errors, but preceding updates/deletes remain committed. Nulled request linkage and dependent-ID lookup order need isolated failure tests. Persona cleanup likewise continues after some dependent-table failures before tombstoning.

Sixteen `migration_backup` relations have nonzero estimated live counts: dm_messages, friend_activity_events, inbox_events, main_messages, notifications, rora_posts, saved_content, self_verse_target_feature_jobs, session, user_profiles, verse_activity_events, verse_aesthetics_seed, verse_boards, verse_embedding_jobs, verse_sub_accounts and verse_user_settings. Estimates are not exact user/content counts. Neither current manifest deletion nor row expiry demonstrates removal from these copied tables, retired volumes, database dumps or provider caches. Backup restoration can reintroduce erased data absent a reconciliation process; this is a potential lifecycle consequence, not an observed restore incident.

'''
report+=table(['Rule/category','Configured interval/trigger','Mechanism/scheduling','Execution evidence'],[(r['id']+' '+r['scope'],r['configured_interval_or_trigger'],r['enforcement_and_schedule'],r['execution_evidence']+'; '+ids(r['evidence_ids'])) for r in retention])
report+='## Browser storage and request metadata\n\nEvery name below is a pattern/category, never an actual token or user value. Cookie domain/path attributes are separate from database lifetimes. Browser-local examples do not mean a host keeps no access logs. The literal operations reconcile to these 22 families; dynamic helper paths are cited.\n\n'
report+=table(['ID / name','Mechanism / fields','TTL/clearing','Purpose, security and limits'],[(b['id']+' '+b['name_or_pattern'],b['mechanism']+'; '+b['field_names_or_categories'],b['lifetime_and_clearing'],b['purpose_and_choice']+'; '+ids(b['evidence_ids'])) for b in browser])
report+='## Self-service and manual capability inventory\n\nThese are implemented capabilities and limits, not conclusions about legal rights or legal sufficiency. In particular, a support mailbox is not evidence of response deadlines, identity verification, export scope or deletion of all retained copies.\n\n'
report+=table(['Control','What changes','What does not follow'],[(c['id']+' '+c['name'],c['implemented_behavior'],c['limits']) for c in controls])
report+='## Policy claim-by-claim comparison\n\nAll current and committed clauses are included, with full exact text from the sanitized extraction, evidence, actual practice and next track. Repeated text remains repeated to preserve version-specific coverage. Two “Rora Main” UI labels are excluded as nonmaterial; 125 material clauses are evaluated across the four document snapshots. Public content snapshots separately substantiate the deployed variant. Legal obligation/disclaimer clauses are sent to research rather than labelled technically compliant.\n\n'
for doc in policy_docs:
 report+='### '+doc['id']+'\n\n'
 report+=table(['Claim / section / exact text','Actual practice and evidence','Disposition / follow-up'],[(c['id']+' / '+c['section']+'<br>'+c['text'],c['actual_practice']+'<br>'+ids(c['processing_flow_ids'])+'; '+ids(c['evidence_ids']),c['status']+'<br>'+c['follow_up']) for c in claim_matrix if c['document_id']==doc['id']])
report+='### Missing topics, kept separate from implementation\n\n'
report+=table(['Omission','Flows/evidence','Follow-up track'],[(o['id']+' '+o['topic'],ids(o['processing_flow_ids'])+'; '+ids(o['evidence_ids']),o['follow_up_track']) for o in omissions])
report+='### Signup/settings/landing/email representations\n\n'
report+=table(['Surface / statement','Actual practice','Status / evidence'],[(r['id']+' '+r['surface']+'<br>'+r['statement_or_description'],r['actual_practice'],r['status']+'; '+ids(r['evidence_ids'])) for r in representations])
report+='''
### Absolute-claim check

The inspected Terms/Privacy do **not** contain a blanket “no tracking,” “no sale/sharing,” “anonymous,” “end-to-end encrypted,” “no AI training/provider access,” “all data stays in one location” or “free forever” promise. These are missing questions for later assessment, not fabricated policy contradictions. Qualified security/retention/minimization wording still needs the actual limitations above. The deployed landing does contain a broad no-algorithm claim and a current-free-with-possible-change statement; the former conflicts with implementation, the latter is not permanent pricing. “Private” row authorization, a hashed code, an aggregate/vector, an owner grant or a private network does not establish any of those absolutes.

## Prioritized findings and work categories

**Fixed by this recon: none.** **Partially fixed/pre-existing work:** birthday schema and current validators/UI exist but release/enforcement/correction gaps remain; selected retention jobs have observed success but cross-store erasure is not proved. **Deferred:** every remediation/operations/policy change below awaits the researched execution brief. **Audit mismatches:** stale manual-deletion policy; “manifest checked before every purge” comment versus caller; old “no media classify endpoint” comment versus current worker `/moderation/scan-media`; older managed-primary reports versus dated OVH cutover; optional SDKs versus actual routing/enablement; public no-algorithm representation versus ranking. These are factual discrepancies, not silently fixed product behavior.

'''
report+=table(['Finding/priority','Evidence and affected mechanism','Required next action / track'],[(f['id']+' '+f['priority']+' '+f['title'],f['detail']+'<br>'+ids(f['processing_flow_ids'])+'; '+ids(f['evidence_ids']),f['next_verification_or_action']+'<br>'+f['follow_up_track']) for f in findings])
report+='## Bounded owner questions and research inputs\n\nThese questions were deferred until useful recon was complete. No legal entity, region, applicable law, transfer mechanism, content-license choice, refund promise, arbitration provision or liability suitability was guessed. Legal researchers should map verified facts to applicable law and evaluate the existing provisions; accepting a policy is not itself the legal basis for each flow.\n\n'
report+=table(['Priority/question','Why and existing evidence','What it blocks / narrow verification'],[(q['id']+' '+q['priority']+' '+q['question'],q['why']+' '+q['existing_evidence'],q['blocks']+'<br>'+q['verification']) for q in questions])
report+='## Coverage reconciliation and precise remaining gaps\n\n'
report+=table(['Metric','Count'],list(counts.items()))
report+=table(['Schema','Relations','Disposition'],[(k,v,'Legacy copies, no active purge linkage' if k=='migration_backup' else 'Domain flows assigned' if k=='public' else 'Framework/config metadata, active personal row use not universally established') for k,v in reconciliation['schema_counts'].items()])
report+='All 190 public relations have a flow classification; no public relation was silently dropped. `sub_accounts` and `subaccounts` are source-literal compatibility aliases absent from the observed public schema; `verse_sub_accounts` is the actual relation. Tables/columns, stored views, FK actions, triggers, RLS metadata and deletion manifest references remain machine-readable. Nonpersonal schema/config/reference families are grouped because their role is service configuration, but names and fields remain individually enumerated. A nullable name/ID/JSON in those families can still be personal when used.\n\n'
report+=table(['Gap/scope','Disposition/detail','Next verification'],[(g['id']+' '+g['scope'],g['coverage_disposition']+'; '+g['detail'],g['next_verification']) for g in coverage])
report+='### All discovered relations and storage boundaries\n\nThe per-column inventory is in JSON; this table is the exhaustive relation/bucket/nonrelational-container reconciliation, not a claim every field is an active public collection.\n\n'
report+=table(['Container','State / coverage','Linked flows / retention'],[(c['id'],c['implementation_state']+'; '+c['coverage_disposition'],ids(c['processing_flow_ids'])+'; '+ids(c['retention_rule_ids'])) for c in containers])
report+='### Source destination candidates\n\nInitial literal-host discovery is intentionally broader than active integrations. Added adapter/browser destinations complete the active AI/font boundary. Operational alert candidates, examples and link-only hosts remain distinguished. No arbitrary user URL list can exhaust future uploads.\n\n'
report+=table(['Host','Disposition','Recipient'],[(d['host'],d['disposition'],d.get('recipient_id') or 'See condition; no active vendor inference') for d in destinations])
report+='## Evidence index and verification\n\nEach evidence entry records source hash, line/locator, environment and strength in the JSON. Line references apply to this checkpoint; refresh after later edits. Read-only database functions/policies are metadata evidence, not proof of perfect authorization. Prior reports are dated secondary evidence. [Synthetic checks](synthetic-verification.json), [final validation](packet-verification.json), [end checkpoint](checkpoint-end.json) and [source payload catalogue](source-payload-shapes.json) preserve what was actually verified.\n\n'
report+=table(['ID / source','Locator / strength / environment','Supports'],[(e['id']+' '+anchor(e),str(e['line'])+' '+e['locator']+'; '+e['evidence_strength']+'; '+e['environment'],e['supports']) for e in evidence])
report+='\nThis phase ends at the factual packet and handoff. No policy replacement, product repair, migration or deployment was performed. Remaining uncertainty is explicitly assigned to source-lineage, safe behavioral verification, provider configuration/contracts, manual operations or legal/operator decisions.\n'
(OUT/'rora-privacy-tos-recon.md').write_text(report)
handoff=f'''# Rora legal update implementation handoff

Prepared6 September2026 from branch `{start['branch']}` / HEAD `{start['head']}` and the separate current working tree. Read [the factual report](rora-privacy-tos-recon.md), [machine inventory](rora-data-processing-inventory.json), [owner questions](#required-research-and-owner-inputs) and [final checkpoint](checkpoint-end.json) before implementing the later researched brief.

## Phase boundary

This phase produced audit artifacts only. Existing Terms/Privacy, application/runtime/config/schema/deployment files were not edited. Do not treat this handoff as authorization to repair/deploy or as replacement legal text. The next brief should specify approved language, operator facts, release scope and engineering/operations work. Preserve request/response contracts and unrelated functions unless explicitly required. Recheck applicable AGENTS instructions. Current age/auth/legal/landing work is pre-existing and belongs to concurrent work; do not reset or rebuild it as a cleanup step.

## Exact content, route and acceptance dependencies

'''
handoff+=table(['Location','Role / implementation consequence'],[
 ('[TermsOfService.jsx](../../../rora-frontend/src/pages/TermsOfService.jsx)','Authoritative current Terms content;14 sections/date2026-03-12; retain approved legal-reader integration'),
 ('[PrivacyPolicy.jsx](../../../rora-frontend/src/pages/PrivacyPolicy.jsx)','Authoritative current Privacy content;12 sections/date2026-09-05; DOB additions are current dirty work, not older public variant'),
 ('[Contact.jsx](../../../rora-frontend/src/pages/Contact.jsx)','Public business-domain contact and mailto/help destinations; verify owner-approved identity/contact'),
 ('[LegalDocument.jsx](../../../rora-frontend/src/pages/legal/LegalDocument.jsx)','Shared legal rendering, section navigation and acceptance/status context; content schema and anchor IDs must remain coherent'),
 ('[InfoPageFrame.jsx](../../../rora-frontend/src/pages/legal/InfoPageFrame.jsx), [InfoRouteHost.jsx](../../../rora-frontend/src/pages/legal/InfoRouteHost.jsx)','Public/direct versus authenticated overlay/return routing; test fresh external URL and in-app exit'),
 ('[InfoLink.jsx](../../../rora-frontend/src/pages/legal/InfoLink.jsx), [infoNavigation.js](../../../rora-frontend/src/pages/legal/infoNavigation.js)','Legal/contact navigation state and origin/return behavior; update link uses consistently'),
 ('[legal-document.css](../../../rora-frontend/src/pages/legal/legal-document.css)','Reader layout/accessibility/mobile handling; avoid unnecessary visual rewrite'),
 ('[main.jsx](../../../rora-frontend/src/main.jsx)','/terms,/privacy,/contact registration and InfoRouteHost integration'),
 ('[Register.jsx](../../../rora-frontend/src/pages/Register.jsx), [RegisterComplete.jsx](../../../rora-frontend/src/pages/RegisterComplete.jsx)','Password and OAuth final checkbox/links; current draft persistence includes token/code fields and prior accepted choice'),
 ('[Auth.jsx](../../../rora-frontend/src/Auth.jsx), [LegalConsentOverlay.jsx](../../../rora-frontend/src/components/LegalConsentOverlay.jsx)','Existing-account legal-status and required-document interaction; legal routes bypass overlay to remain readable'),
 ('[legalPolicy.js](../../../backend-logic/roraArch/contracts/legalPolicy.js)','Canonical required version/date contract; coordinate text/effective date, never silently increment both without approved scope'),
 ('[legalConsentService.js](../../../backend-logic/roraArch/services/legalConsentService.js)','Authenticated status and current-version persistence; settings.legal latest-value stamping, no append-only history/hash'),
 ('[authOnboardingService.js](../../../backend-logic/roraArch/services/authOnboardingService.js)','Signup/OAuth final validation and acceptance persistence; caught failures can let account creation continue'),
 ('[signupCompleteProfileSchema.js](../../../backend-logic/roraArch/schemas/signupCompleteProfileSchema.js), [oauthCompleteProfileSchema.js](../../../backend-logic/roraArch/schemas/oauthCompleteProfileSchema.js)','Required DOB and acceptedTerms/acceptedPrivacy true schema contracts'),
 ('[mainController.js](../../../backend-logic/roraArch/mainController.js)','Auth/legal/birthday routes and validator/middleware registration; preserve current service signatures'),
 ('[settingsService.js](../../../backend-logic/roraArch/services/settingsService.js)','Service-owned legal settings and distinct recommendation/data preferences; generic settings patch should not forge acceptance'),
 ('[birthdayPolicy.js](../../../backend-logic/roraArch/contracts/birthdayPolicy.js), [birthdayService.js](../../../backend-logic/roraArch/services/birthdayService.js)','Exact-date validation and null-only save; missing correction/global eligibility behavior is engineering, not policy copy'),
 ('[sessionGuard.js](../../../backend-logic/roraArch/contracts/sessionGuard.js), [requireAuth.js](../../../backend-logic/middlewares/requireAuth.js)','Refresh birthdayRequired without disclosing date; auth gate not universal DOB/assent denial'),
 ('[experienceContent.js](../../../rora-landing/src/lib/experienceContent.js)','Current landing legal/contact/app links and examples; coordinate with landing refinement owner, do not deploy unreviewed concurrent work'),
 ('[waitlistRoute.js](../../../backend-logic/waitlistRoute.js)','Public pre-account collection separate from account signup; review waitlist notice/contact-use scope')])
handoff+='''
Frontend settings/help/footer and signup references must be re-searched for `/terms`, `/privacy`, `/contact`, `InfoLink`, `LEGAL_POLICY_VERSIONS` and equivalent constants at implementation time. Source may change after the audit. Keep historical policies/acceptance evidence if approved research requires them; do not replace old timestamps with new values merely to make status green.

The deployed public document baseline remains older than the current working reader/privacy/birthday changes. Publish against a chosen release, not an assumed union of all source branches. Recheck production body/date, backend required versions and feature enforcement after an authorized rollout. The original audit attempted a health fetch but did not independently recertify today’s backend SHA; prior product report’s SHA proof is dated evidence.

## Changes wording alone cannot perform

'''
handoff+=table(['Work package','Evidence / implementation boundary','Reviewable acceptance criteria for later work'],[
 ('Private attachments/public creation images','F-01/F-11; messagingService upload/default bucket/local fallback; translation applyCreationVisuals; media contract/domain routes','Synthetic member/nonmember/revoked-member byte fetches prove desired authority; migration strategy for existing URLs/objects; explicit public identity-image notice if intentional'),
 ('Request logging/operational redaction','F-02/F-18; server pinoHttp/shared logger; Observer context/redaction','Synthetic cookie/token/query and personal-text probes absent from actual configured log/provider payload; retention/access/historic sink plan documented'),
 ('Learning/search/reset controls','F-03; verseService logFeedEvent/applyTasteSignalFromPostInteraction/searchSubmit; Main event/V2/daily stats','A matrix separately proves collection/calculation/use/display/existing-history behavior and background jobs for each toggle; avoid treating single UI state as complete opt-out'),
 ('Deletion/retention/retries','F-04/F-05/F-14; accountDeletionService/model/manifest, live FK/trigger definitions, persona script, objects/queues/backups','Isolated failure/retry+dependency tests, byte/derived cleanup proof, job execution evidence and backup-restore erasure reconciliation; do not run mutating pgproof against production'),
 ('Age scope/correction/rejected signup','F-06; exact DOB schema/current UI/backend and pre-age pending credentials','Approved age/guardian/DOB rationale, endpoint timing and existing-account gate; null-only correction alternative; safe rejected/pending retention behavior'),
 ('Durable assent/versioning/change notice','F-08/F-16; latest settings/current stamping and caught persistence error','No required-evidence loss on failure; approved version/hash/history and notice/reacceptance/decline model; migrations only if later brief authorizes'),
 ('Rights/copyright/incident/support process','F-09/F-15; contact/cases/appeals, scoped support grants','Assigned responsible roles, identity verification, request tracking, formats/scope and response process; export tool where needed; safe handling of nonuser/case evidence'),
 ('Optional providers and vendor contracts','F-07/F-13/F-17/F-20; live AI routing and builder-view eligibility, local absence booleans, DB email log mode','Read-only deployed config/account confirmation and applicable contracts; source SDK presence must not activate a feature or create a policy guarantee'),
 ('Public representations','F-19 and REP matrix; deployed landing no-algorithm, current suggestion/opt-out/owner/persona claims','Remove overbroad representations in approved release; verify source and public rendering; coordinate existing landing work')])
handoff+='''
## Tests and safe verification

Current tests to inspect and use narrowly after the approved change:

- `rora-frontend/tests/visual/legal-pages.spec.ts`: public/direct/overlay legal reader and layout/navigation behavior.
- `rora-frontend/tests/visual/signup-redesign.spec.ts` and `auth.spec.ts`: signup/OAuth links, checkbox, birthday and auth UI. Inspect fixtures, API intercepts and screenshot output paths first; use audit/disposable output rather than rewriting tracked baselines unless authorized.
- `backend-logic/tests/birthdayPolicy.test.mjs`: pure date/calendar/schema/session projection tests.
- `backend-logic/tests/birthdayCompletion.test.mjs`: mocked data/logger and isolated Express birthday completion tests; inspect any imports before execution.
- `backend-logic/tests/accountDeletionManifest.pgproof.mjs`: **not run in recon** because live pgproof suites may mutate; isolate database fixtures before using it.
- Existing translation, intelligence, moderation and resource contract suites can validate the relevant affected contract; avoid broad application boots, real provider calls, migrations or production signup/deletion actions.

Recon verification actually performed: explicit read-only SQL metadata/config/aggregate queries; anonymous public/local browser GETs; static parse success for1,730 files; five pure birthday/session assertions; installed request-serializer synthetic exposure check; saved-FK/manifest comparison; final JSON/reference/source-link/redaction/checkpoint validation. No claim of a passed application-wide build, lint, full auth flow, actual send, paid inference, private-object fetch or destructive lifecycle test is made. Run only the smallest realistic tests appropriate to later edits and approved isolated data.

## Required research and owner inputs

'''
handoff+=table(['Question','Needed next','Blocks'],[(q['id']+' '+q['question'],q['verification'],q['blocks']) for q in questions])
handoff+='''
Researchers should return a flow-to-purpose/legal-basis matrix based on verified markets/operator facts; recipient/transfer/retention requirements; age/children and optional-choice analysis; content-owner/member/AI/source-license choices; complaint/rights/incident procedures; and review of existing warranty/liability/termination/change provisions. Do not import another platform’s language as a ready-made answer. Do not assume legal “sale/sharing,” “anonymous,” “processor/controller,” biometric processing or automatic-decision status solely from technical labels.

The execution brief should distinguish approved Privacy edits, Terms edits, supporting notices, manual operations and engineering tasks. Supply exact effective dates/version IDs, supported languages, contact/entity facts, content-license/contract choices, release scope and acceptance/notification requirements. It should state any unresolved owner fact that prevents publication rather than filling it with a placeholder legal claim.

## Same-agent continuation checklist

1. Read the final checkpoint comparison and current git status; refresh material files changed since audit. Preserve concurrent auth/legal/landing work.
2. Read the researched brief and verified owner facts. Map each approved change to FL/DE/REC/R/UC/F/CLAIM/REP/OM IDs; keep unfixed behavior visible.
3. Implement the smallest cohesive approved change. Do not alter unrelated backend functions or contracts. Security/auth/moderation edits require fresh verification first.
4. Run targeted safe tests and document actual results under docs/reports. Prepare a concrete reviewable change before any final deployment/publication approval required by the next brief.
5. On authorized release, verify public rendered text/date/links, server required versions, signup/OAuth/existing-account acceptance and relevant feature behavior. Do not equate a successful frontend build with backend/schema deployment.
6. Report fixed, partially fixed, deferred and audit-mismatch items separately. Close a finding only with changed-file evidence and concrete verification.

The factual packet is complete at its stated observation/coverage boundaries. The remaining questions are assigned, not silently assumed. Await the researched legal execution brief before replacement drafting or product changes.
'''
(OUT/'rora-legal-update-handoff.md').write_text(handoff)
print(json.dumps({'counts':counts,'report_bytes':len(report.encode()),'handoff_bytes':len(handoff.encode())}))
