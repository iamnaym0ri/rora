"""Authoritative proposed legal text and per-paragraph evidence/decision metadata.
Run from repo root. Generates Markdown and JSON for the isolated local reader.
This does not set a legal version or publish/activate a document.
"""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parent
CURRENT = 'Verified current behavior'
UNRESOLVED = 'Unresolved; cannot yet support the proposed claim'
FUTURE = 'Future proposal; excluded from present-tense disclosure'
docs = {}

def document(key, title):
    docs[key] = dict(title=title, status='Review draft — not in force', prepared='2026-09-06',
                     effectiveDate=None, version=None, sections=[])

def section(key, sid, title, flows, findings, paragraphs, decisions='', state=CURRENT):
    blocks=[]
    for index, paragraph in enumerate(paragraphs, 1):
        overrides = paragraph if isinstance(paragraph, dict) else dict(text=paragraph)
        blocks.append({**dict(id=f'{sid}.{index}', state=state, flowIds=flows.split(),
                           findingIds=findings.split(), decisionIds=decisions.split()), **overrides})
    docs[key]['sections'].append(dict(id=sid.lower(), code=sid, title=title, blocks=blocks))

def proposed(text):
    return dict(text=text, state=UNRESOLVED)

document('privacy', 'Privacy Policy')
section('privacy','P1','Who operates Rora and what this notice covers',
        'FL-visitor FL-waitlist FL-support FL-infrastructure','F-16',[
    proposed('Rora is operated by {{operator.legal_name}}, established at {{operator.business_address}} ("Rora", "we", "us"). We are responsible for the personal information described in this notice. Contact us at {{operator.monitored_privacy_email}}; our legal and privacy contact details are also available on the Contact page.'),
    'This notice covers Rora’s public websites and waitlist, account registration, Rora Main, Verses, messaging, media, discovery, support, safety and administration. It also covers information retained from earlier versions of features. A feature described here may be available only in a particular Verse or deployment.',
    'Rora Main is the account-level home for your identity, activity and participation across Rora. A Verse is an environment with its own purpose, membership and experience. Verse personas can look different to other people but remain linked to your account inside Rora. An independently operated website or service that you visit from Rora has its own privacy practices.',
    proposed('Acknowledging this notice means that it has been provided to you. It is separate from agreeing to the Terms of Service and from giving consent to a particular optional use of information. Where a processing activity requires consent, we will request it for that purpose and explain how to withdraw it.')
], 'Q-01 Q-02 Q-09')

section('privacy','P2','Information you provide',
        'FL-waitlist FL-signup FL-age FL-profile FL-maincontent FL-mainmsg FL-versemsg FL-creation FL-publishing FL-ownership FL-support FL-commercial',
        'F-06 F-10 F-15',[
    'Before you have an account, the waitlist collects your email and any optional name, Instagram handle or explanation you supply. Registration collects email, a username, authentication information and, in the birthday-enabled signup flow, your full date of birth. Password authentication stores a password hash. Verification, pending-account and reset records can exist even if you do not finish registration or are later ineligible.',
    'You may supply a display name, biography, profile and background pictures, links and Verse personas. We also record settings and the relationships you create, including follows, memberships, blocks, invitations, referrals and join requests. Required fields are identified in the relevant form; optional profile details are not needed merely to create an account.',
    'Content includes posts, replies, private messages, channel messages, attachments, Reader publications, Showcase items, captions, references, saved or curated items and edits. Creating a Verse supplies its name, requested address, description or brief, audience choice, setup answers, image selections, crop information and revisions. Ownership and transfer actions create records about who can manage an environment.',
    'Reports, appeals, feedback and support requests can contain the text, links, screenshots, files, contact information and diagnostics you choose to send. Support staff may add case notes. Supply only information needed for the request, particularly where another person is involved; do not email illegal images.',
    'Backer and referral features can hold codes, reservations, claims and associated account or entitlement records. These records are distinct from a payment-card collection or advertising system; any purchase or new advertising feature needs its own relevant information before use.'
], 'Q-02 Q-08')

section('privacy','P3','Information observed or derived during use',
        'FL-visitor FL-session FL-presence FL-maincontent FL-hubsignals FL-aesthetic FL-signals FL-embedding FL-moderation FL-observer FL-aicost FL-admin',
        'F-02 F-03 F-07 F-18 F-19',[
    'Requests to Rora and its infrastructure produce network and technical information such as IP addresses, browser or device information, request paths, session and device identifiers, response status, timestamps and errors. Security systems also process authentication attempts, verification or reset activity, rate-limit information and privileged-access records. Request and diagnostic logs can contain personal strings submitted through a request or included in an error.',
    'Participation creates activity and delivery records, including last-seen or presence information, notifications, read or unread state, message delivery information and event counts. Notifications and optional digests use the information needed to identify activity; the traced digest payload uses event counts rather than private message bodies.',
    'Discovery uses interactions such as impressions, clicks, joins, dismissals, likes, saves, searches, time spent and return visits. Rora can derive interest or taste profiles, weights, image features, vectors and similarity scores from these inputs. A vector is a numerical representation used to compare content or interests. Information linked to your account or persona is not anonymous merely because it is represented numerically.',
    'Moderation and operations produce reports, content snapshots, risk or safety scores, review outcomes, audit trails, support-access records and operational exports. AI usage records separately include provider or model routing, attempts, token or usage totals, costs, timestamps and associated account, Verse or run identifiers. Not every accounting entry contains a raw prompt.',
    'Controls affect different parts of this processing. In particular, switching off a discovery or search setting does not currently stop every related event writer or derived-profile update. Section P11 explains the present limitations.'
], 'Q-05')

section('privacy','P4','Information from other people and services',
        'FL-oauth FL-profile FL-maincontent FL-mainmsg FL-versemsg FL-seed FL-connectors FL-external FL-moderation',
        'F-17 F-20 L-01',[
    'Other people may mention you, message you, invite you, include you in uploaded material or submit a report about you. That may provide information about people who do not have a Rora account. Contact us if your information appears on Rora and you need help or wish to make an applicable privacy request.',
    'When you choose Google or Discord sign-in, the provider supplies permitted account identifiers and profile information, which may include your email, name and image. Optional account connections can supply further information within the permissions you grant. Rora maintains linking and authentication state to support those connections.',
    'A configured Spotify connection can provide listening or activity information, account identifiers and authorization tokens. Other providers can supply GIF results, remote media or call connection information when those features are enabled and used. The connection screen and the provider’s permission screen identify the requested access.',
    'Imported discovery material can include images, source links, photographer or creator names, captions, tags and license or source metadata. The inspected image import and discovery paths include Pexels content. Attribution or public availability does not by itself authorize every subsequent use; Rora’s own source permissions must cover the processing it performs.'
], 'Q-03')

section('privacy','P5','Purposes and legal grounds',
        'FL-signup FL-age FL-session FL-profile FL-creation FL-publishing FL-hubsignals FL-aesthetic FL-moderation FL-support FL-observer FL-aicost FL-commercial FL-deletion',
        'F-03 F-06 F-07',[
    'Rora uses information to register and authenticate accounts; check the age supplied; deliver messages, content and requested features; manage membership, permissions and ownership; store settings; and handle account changes. These functions use different information according to the action you take.',
    'Additional purposes include recommending environments or content, maintaining interest profiles and search or discovery features; assisting Verse setup and naming; finding similar images; communicating account or security information; and providing support. Reliability and safety processing includes debugging, performance and cost management, fraud and abuse prevention, moderation, appeals, access accountability and handling legal requests.',
    proposed('Where EU or UK data-protection law applies, our proposed allocation is: contract necessity for account access and the core functionality you request; legitimate interests for proportionate security, service reliability, support, cost control and appropriate service development; applicable legal obligations for processing a specific law requires; and consent for optional processing where that is the required basis. Discovery and profiling require a separate assessment of their intrusiveness, your reasonable expectations and safeguards, including for teenagers. The release-specific purposes and bases are {{privacy.approved_purpose_basis_schedule}}.'),
    proposed('We do not treat every useful feature as necessary to perform a contract, every safety activity as a legal obligation, or your acknowledgment of this notice as consent. Where we rely on legitimate interests, those interests must be balanced against your rights. Where we rely on consent, you can withdraw it for the future without affecting processing that was lawful before withdrawal.'),
    proposed('New purposes that are materially different will be assessed and explained before they begin, with a separate choice or agreement where required. These documents do not give permission for unrelated future uses simply because a new technology or business model becomes available.')
], 'Q-02 Q-05 Q-07')

section('privacy','P6','Audiences, identity and access',
        'FL-profile FL-maincontent FL-mainmsg FL-versemsg FL-creation FL-publishing FL-ownership FL-media FL-support FL-admin',
        'F-01 F-11 F-12 F-15',[
    'What other people can see depends on the feature, publication state, membership and audience settings. Public profiles and published material may be seen outside your immediate membership and copied or redistributed. Rora can internally associate your Main identity and Verse personas; a different persona is not a guarantee that your identities cannot be linked by people who recognize your content or activity.',
    'Owners and delegated local roles administer their Verse within the permissions Rora gives them. They are not automatically Rora staff and do not receive unrestricted access to platform account records or unrelated conversations. Authorized platform staff have separate moderation, administration or support roles. Some support access requires a scoped, time-limited grant; this does not describe every staff access path.',
    'Main can surface eligible Reader or Showcase work from joined Verses under the relevant publication and access rules. That is distinct from distributing private conversations. ChannelHub, Reader and Showcase have different participation and publishing models. Aesthetic is a Rora-made beta environment with its own discovery and learning behavior.',
    'Main direct-message text uses participant access checks, but its attachment delivery currently uses publicly reachable file links. Verse creation, background and search imagery also uses public resource delivery even when the Verse itself has restricted access. A restricted page or message audience therefore does not by itself protect the underlying file from someone with its link. Avoid uploading sensitive files through these paths until their delivery protections have been changed.',
    'ChannelHub has a separate private-attachment path with membership checks and time-limited delivery. These protections depend on the specific path and do not apply automatically to every upload. Changing an audience or removing a message may not invalidate an existing file link or a copy already downloaded.',
    'Original uploads can contain embedded file metadata, such as camera or location information. Some image editing creates a new image, but Rora does not currently strip all metadata from every upload. Remove sensitive metadata before uploading. Other members, recipients, external sites and caches can retain copies beyond Rora’s direct control.'
], 'Q-05 Q-07')

section('privacy','P7','AI, similarity and automated assistance',
        'FL-creation FL-embedding FL-seed FL-hubsignals FL-aesthetic FL-moderation FL-observer FL-aicost',
        'F-07 F-18 F-20 L-01',[
    'Verse setup can send the text of your setup brief and associated planning context to OpenAI to suggest a structure. In the inspected setup path, selected creation images are attached after text planning and are not sent with that planning request. This does not mean images never reach another AI feature.',
    'Hosted OpenCLIP processing turns eligible images into numerical features for similarity and discovery. A separate naming workflow sends sample images, captions and nearby candidate names or similarity context to OpenAI to suggest names for aesthetic groupings. The current candidate-selection path does not consistently enforce the intended public-content boundary; this must be resolved before Rora can promise that restricted user material is excluded. The source review did not establish that any particular private item was actually transmitted.',
    'Discovery can rank or select results using interactions, inferred interests and content similarity. Optional media-safety processing can use Google Cloud Vision where configured, alongside rules and review tools. Automated assistance can produce mistakes; enforcement and review depend on the workflow and cannot be described as uniformly human or uniformly automatic.',
    'Rora’s Observer diagnostic system can send bounded operational context, errors, routes or stack information to Anthropic for analysis and advice. Credential-pattern redaction reduces some exposure but does not reliably remove all personal information in free text. Observer advice is not itself an executable authorization to change the platform.',
    'Rora and an AI provider can keep different records. Rora’s routing, accounting and diagnostic stores are separate from provider abuse-monitoring, service or legal-retention records. Provider retention, processing regions and any account-specific exceptions require the applicable service configuration and agreement; there is no universal zero-retention guarantee.',
    proposed('Rora’s proposed content license does not authorize licensing your content to train unrelated general-purpose AI models. Any such new use would require a separate assessment of permissions, notice and any necessary agreement or consent. The approved provider-specific training and retention disclosures for the services used are {{vendors.approved_ai_schedule}}.')
], 'Q-03 Q-05 Q-07')

section('privacy','P8','Recipients, providers and international processing',
        'FL-infrastructure FL-oauth FL-signup FL-creation FL-embedding FL-seed FL-moderation FL-observer FL-connectors FL-calls FL-external FL-admin',
        'F-07 F-13 F-16 F-17 F-18 L-01',[
    'Infrastructure recipients include the services used to host the application, database, object storage, inference, queues, caches and delivery network. The inspected topology includes Supabase, Railway, Vercel, OVH and Cloudflare in different roles. Redis supports server-side operational state. These names do not establish a particular contractual entity, country or retention schedule.',
    'Material feature providers include OpenAI for setup and naming, Anthropic for diagnostic assistance, Google or Discord for chosen sign-in methods, and Pexels as an image source. Email delivery can use Resend where configured; the observed runtime also included a log-mode email setting, so a prepared message does not necessarily establish that an external delivery provider sent it.',
    'Spotify connections, LiveKit calls, Giphy search and Google Cloud Vision safety checks are conditional on feature configuration and use. A direct request for externally hosted media or fonts can give the remote host your IP address and request information. Some search and media requests pass through Rora’s backend or caches, but that does not proxy all external resources.',
    'Participants and the audience you select receive information through the features described in P6. Authorized support and moderation recipients can receive relevant case material. Information may also be disclosed in response to a valid legal requirement or where lawfully necessary to address serious harm, fraud, security incidents or legal claims. The amount disclosed and any restriction on notice depend on the particular request.',
    proposed('A reorganization or transfer of the service may require disclosure of relevant information to advisers or a successor, subject to appropriate safeguards and applicable notice requirements. It does not remove the duties that apply to that information.'),
    proposed('Our approved recipient and transfer schedule identifies {{vendors.contracting_entities_and_roles}}, {{vendors.processing_countries}} and, where required, {{vendors.transfer_mechanisms_and_safeguard_request_route}}. Depending on the service, a recipient may act on Rora’s instructions or independently for its own account, security or legal purposes. Contact us for applicable safeguards and their scope.')
], 'Q-01 Q-02 Q-03 Q-04')

section('privacy','P9','Cookies, browser storage and device choices',
        'FL-visitor FL-signup FL-oauth FL-session FL-presence FL-hubsignals FL-aesthetic FL-admin',
        'F-03 F-10 F-17',[
    'Cookies support login sessions, request protection and separately privileged staff sessions. Rora also uses session storage and local storage; those mechanisms can hold information even where a browser blocks some cookies. Browser storage and the server’s copy of information have separate lifecycles.',
    'The inspected signup implementation stores resumable drafts in both session and local storage. These drafts can include contact or profile fields, backer details, verification codes and a pending signup token. The local fallback has a six-hour age check, but the session copy does not apply the same expiry check. Clearing a draft in the browser does not delete a pending registration record on the server.',
    'Other storage families include sign-in intent and return navigation, first or last visit and motion preferences, discovery impression limits, selected message threads, Main search, local likes, Aesthetic tracker state, command-launcher state, post or setup drafts, Verse search, ChannelHub resume state and staff appearance preferences. Some entries support a requested interface function; others relate to activity, search or personalization and require a purpose-specific assessment.',
    'You can clear site data or use browser settings to limit storage. That can sign you out, remove unsent drafts or reset preferences and may prevent some features from working. It does not remove all information already sent to Rora or an external provider, or withdraw every server-side choice.',
    proposed('Where applicable law requires a separate choice for a storage purpose, that purpose will not be treated as necessary merely because it appears in this notice. Our release-specific storage classification and controls are {{privacy.approved_storage_schedule_and_choices}}. Rora does not currently have a verified platform-wide implementation that treats every browser privacy signal as an opt-out; the approved response to applicable signals is {{privacy.signal_handling}}.')
], 'Q-02 Q-05')

section('privacy','P10','Retention, deletion and remaining copies',
        'FL-signup FL-age FL-session FL-maincontent FL-mainmsg FL-versemsg FL-media FL-signals FL-moderation FL-support FL-observer FL-aicost FL-deletion FL-personadelete FL-infrastructure',
        'F-04 F-05 F-09 F-14',[
    'Retention varies by category and purpose. Account and profile data support the account; content and membership records support participation and publishing; security, moderation, support and legal records can require a different period. A technical expiry value is not evidence that every copy was erased when that value elapsed.',
    'For example, verification codes have a ten-minute validity window, while pending-registration cleanup uses a separate thirty-minute threshold. These values do not promise deletion of every failed or abandoned attempt, email, browser draft or log at those times. Access-token expiry also does not erase all associated connection history.',
    'Self-service account deletion normally starts a thirty-day hold with a cancellation option. Ownership can block the normal path; the force-delete path can leave affected environments ownerless and dormant. Processing after the hold depends on cleanup jobs and can be delayed or partially fail. The hold ending is not confirmation that all stores have been purged.',
    'Leaving a Verse, deleting a persona, removing an individual item, archiving an environment and deleting an account have different effects. Some actions remove or hide content, while others retain an environment or publication, replace an author reference or support restoration. Review the action-specific explanation and contact us about content or information you still need removed.',
    'Separate copies can remain in object storage, derivatives, caches and queues, search or recommendation records, migration or backup copies, diagnostics, audit evidence, mail and provider systems. Current cleanup is not a verified end-to-end erasure process across all of these locations. Material held by other participants or independent sites may remain outside Rora’s control.',
    proposed('The approved retention schedule specifies {{retention.category_periods_or_criteria}}, {{retention.backup_and_restore_rules}} and {{retention.legal_hold_review_rules}}. Information retained for a legal obligation, evidence or a legal claim must have a documented reason, restricted access and a review or disposal rule; such exceptions are not a blanket permission to keep everything indefinitely.')
], 'Q-04 Q-06 Q-07')

section('privacy','P11','Controls, requests and your rights',
        'FL-profile FL-presence FL-hubsignals FL-aesthetic FL-connectors FL-calls FL-support FL-deletion FL-personadelete FL-admin',
        'F-03 F-05 F-09 F-15 F-17',[
    'Available controls include editing supported profile fields, selecting supported audiences and defaults, blocking or managing relationships, notification choices, discovery settings, leaving a Verse, certain persona or content removal actions, disconnecting optional services and requesting or cancelling account deletion. Availability and consequences differ by feature.',
    'Main personalization settings affect parts of recommendation use, but linked raw interaction events can still be recorded. In Aesthetic, disabling tracking does not stop every taste-profile writer. Turning off saved search history does not currently prevent the query from appearing in other event information or updating a taste profile. Reset affects selected records or windows, not every event, vector, derived label, backup or provider copy. These controls should not be understood as a complete collection opt-out or erasure request.',
    'Disconnecting a service changes Rora’s connection state. You may also need to revoke permissions with the provider. Disconnection does not necessarily erase listening activity, diagnostic records or information already received. Joining a configured call involves participant, connection and media processing; do not assume that all deployments offer calls, recording, transcription or end-to-end encryption.',
    proposed('Depending on applicable law and your circumstances, you may have rights to access or obtain a copy of information, correct it, delete it, restrict processing, object to processing, receive portable information, withdraw consent or complain to a competent privacy authority. Sale, sharing, targeted-advertising, profiling or automated-decision rights must be assessed under the law that applies. The regional additions and request or appeal routes approved for this release are {{privacy.regional_rights_and_authority_details}}.'),
    proposed('Send a request through {{operator.monitored_privacy_email}}, including the action sought and enough information to locate the relevant account, content or relationship. You do not need a Rora account to raise a privacy concern. We will use proportionate verification and ask for additional information only when needed; do not send identity documents or passwords without a specific, justified request. Requests will be assessed within applicable legal time limits, with reasons for any permitted limitation or extension.'),
    'The inspected product does not provide a complete general-purpose self-service data export or date-of-birth correction form. Staff operational exports are not a substitute for an account holder’s privacy request. If you cannot sign in, have an incomplete or restricted account, or need a change not supported in settings, use the public Contact page.'
], 'Q-01 Q-02 Q-05 Q-06')

section('privacy','P12','Security and staff access',
        'FL-session FL-mainmsg FL-versemsg FL-media FL-moderation FL-support FL-admin FL-infrastructure',
        'F-01 F-02 F-12 F-15 F-18',[
    'Rora uses HTTPS, session and authentication controls, access permissions, rate limits and separate privileged staff capabilities. Some sensitive connector tokens are encrypted in storage. Safeguards vary by system; these measures do not mean that all data has identical protection or that breaches cannot occur.',
    'Messages are processed in a form the service can read. Rora does not offer a platform-wide promise of end-to-end encryption or that no staff member can ever access message content. Applicable permissions, moderation evidence and support mechanisms determine access. Owner permissions and platform staff permissions are separate.',
    'Publicly reachable media paths, original-file metadata and diagnostic text have the limitations described in P6 and P7. Security controls do not erase another person’s copy or make a publicly delivered file confidential. Use a strong, unique password, protect recovery and verification information, and report suspected account compromise through Contact.',
    proposed('A suspected incident will be assessed, contained and recorded, with notification to affected people or regulators where the applicable law requires it. The approved incident contact and accountable roles are {{operations.incident_contact_and_roles}}. This is not a promise of perfect prevention or an unsupported response time.')
], 'Q-03 Q-06')

section('privacy','P13','Age eligibility and younger people',
        'FL-waitlist FL-signup FL-age FL-profile FL-hubsignals FL-aesthetic FL-deletion',
        'F-06 F-09 F-10',[
    'The birthday-enabled registration and account-completion flow requires a supplied date of birth that indicates an age of at least sixteen. Your full date of birth is not shown on your public profile. The check relies on the date you supply; it is not independent identity or age verification, and some older accounts can have a missing birthday.',
    'Waitlist, visitor and pending-registration information may be collected before eligibility is established. An unsuccessful age check does not currently prove that every earlier record was automatically erased. Contact us if you believe an ineligible child’s information is held by Rora or if a birthday needs correction.',
    proposed('Our confirmed age and capacity rule, markets and handling of ineligible applicants are {{age.approved_rule_and_markets}}, {{age.rejected_and_existing_account_procedure}} and {{age.correction_route}}. Requiring users to be sixteen does not remove obligations that may apply to children or to sixteen- and seventeen-year-olds. Any additional age-assurance process will be explained before collecting further verification information.')
], 'Q-02 Q-06')

section('privacy','P14','Changes, versions and contact',
        'FL-signup FL-age FL-support FL-admin',
        'F-08 F-16',[
    proposed('This notice takes effect on {{release.privacy_effective_date}} and has version {{release.privacy_version}}. The legal history page will identify earlier notices and their applicable dates. A review draft or source snapshot is not an effective notice.'),
    proposed('When information practices materially change, we will provide appropriate notice before the change where required, explain the important differences and obtain a new purpose-specific consent when necessary. A privacy-notice update is not, by itself, permission for a new use or a new contract acceptance.'),
    proposed('For privacy, account or information-rights questions, contact {{operator.monitored_privacy_email}} or {{operator.publishable_postal_address}}. The Contact page remains a public route for people who cannot sign in. The applicable regulator, representative or data-protection-officer details, if required, are {{privacy.required_regional_contacts}}.')
], 'Q-01 Q-02 Q-06 Q-09')

document('terms', 'Terms of Service')
section('terms','T1','Your agreement with Rora', 'FL-visitor FL-signup FL-support','F-08 F-16',[
    'These Terms are an agreement between you and {{operator.legal_name}}, established at {{operator.business_address}} ("Rora", "we", "us"), for use of Rora’s sites, account services, Main, Verses and related features. They take effect on {{release.terms_effective_date}}, version {{release.terms_version}}. Legal contact: {{operator.monitored_legal_email}} and {{operator.publishable_postal_address}}.',
    'You agree to these Terms through the affirmative agreement action presented when registering or when a material Terms update requires renewed agreement. We will identify the version being presented. Do not agree on someone else’s behalf unless you have authority to bind them.',
    'The Privacy Policy explains information practices. Acknowledging that notice is different from agreeing to these Terms and from consenting to a specific optional processing purpose. Additional clearly identified terms may apply to a particular feature, but they do not silently change the rights granted for unrelated uses.'
], 'Q-01 Q-02 Q-09', UNRESOLVED)

section('terms','T2','Eligibility and age', 'FL-signup FL-age FL-waitlist','F-06',[
    'You must be at least sixteen to create or use a Rora account and must have legal capacity to agree to these Terms. If the law where you live requires a parent or guardian’s permission, you must have it. Rora is not offered where providing it or your use would be unlawful. The approved market-specific age or capacity additions are {{age.regional_terms}}.',
    'Provide your real date of birth when requested. The current birthday check calculates eligibility from the date supplied; it is not independent verification of every user’s age. Do not circumvent an eligibility restriction or provide another person’s information to pass it.',
    'Contact us if your birthday is wrong or you believe an account is ineligible. We may limit access while an eligibility issue is assessed and will handle associated information under the Privacy Policy and applicable law. Merely visiting a site or joining a waitlist does not establish account eligibility or agreement to future account terms.'
], 'Q-02 Q-06', UNRESOLVED)

section('terms','T3','Accounts, identity and security', 'FL-signup FL-oauth FL-session FL-profile FL-ownership','F-15',[
    'Use accurate account and recovery information and keep it up to date where the service supports changes. Pseudonyms and different Verse personas are allowed, but do not impersonate another person or organization, falsely claim authority or use an identity to defraud or intimidate. Personas remain associated with your Rora account internally.',
    'Protect your password, verification codes, recovery methods and connected accounts. Use the supported recovery process if you lose access, and notify us of suspected unauthorized access. You are responsible for activity you authorize; responsibility for unauthorized activity depends on the circumstances and applicable law.',
    'Do not sell, rent, share or transfer an account or its credentials without Rora’s express permission. A supported transfer of Verse ownership is a different action and must follow the applicable workflow; it does not transfer someone else’s account, private communications or copyright.'
], 'Q-07', UNRESOLVED)

section('terms','T4','Main, Verses and publishing', 'FL-profile FL-presence FL-hubsignals FL-maincontent FL-mainmsg FL-versemsg FL-creation FL-publishing FL-ownership FL-aesthetic','F-11 F-15 F-19',[
    'Rora Main is the account-level home for participation, identity and discovery. Verses are distinct environments with their own membership, roles and experiences. ChannelHub supports community conversation; Reader and Showcase support different forms of authored or curated work. Aesthetic is a Rora-made beta environment with its own discovery features. Not every feature is available in every environment.',
    'Membership, author, owner and delegated roles provide only the permissions implemented for them. A local title does not make someone a Rora employee or give them unrestricted access to platform records. Platform safety rules and applicable law continue to apply inside a Verse. Presence, notifications, read state and environment recommendations depend on the feature and its settings; the Privacy Policy explains the associated activity information and control limits.',
    'Eligible Reader and Showcase work from joined Verses can appear through Main under the applicable access and publication rules. Private conversations are a separate audience. The visibility of an environment, the visibility of an item and the delivery of its attached file can differ; consult the Privacy Policy and upload notice before sharing sensitive material.'
], 'Q-07', UNRESOLVED)

section('terms','T5','Owner and local moderation responsibilities', 'FL-creation FL-ownership FL-versemsg FL-moderation FL-support','F-15',[
    'Owners and people with delegated permissions may organize content, membership and local rules within the service’s capabilities. Make significant local rules understandable and apply them honestly. Local rules cannot authorize conduct prohibited by these Terms, override Rora’s safety actions or take away rights that the law protects.',
    'Do not misuse local permissions to expose private information, demand credentials, coerce a member, trade moderation outcomes for undisclosed benefits or retaliate against good-faith reporting. Handle information obtained through moderation only for legitimate administration and safety purposes.',
    'Explain any independent collection of member information you undertake, obtain the permissions the law requires and protect that information. Do not suggest that a Verse is an official Rora service or that Rora endorses its owner unless authorized. Use supported ownership and continuity tools and explain material consequences to affected participants where reasonably possible.'
], 'Q-06 Q-07', UNRESOLVED)

section('terms','T6','Your content and the service license', 'FL-maincontent FL-mainmsg FL-versemsg FL-creation FL-publishing FL-ownership FL-media FL-embedding FL-deletion FL-personadelete','F-04 F-09 F-15 F-20',[
    'You retain the rights you hold in content you submit. You must have the rights or other lawful authority needed for your submission and the uses you request. Attribution alone does not create permission, and an owner’s role does not give them copyright in other members’ work.',
    'You grant Rora a nonexclusive, worldwide, royalty-free license to host, store, copy, transmit, display and technically adapt your submitted content only as reasonably needed to provide the service you use. This includes formatting and generating delivery versions, serving the authorized audience, supporting requested publication and eligible discovery, maintaining reliability and applying safety rules. Rora may permit its service providers to perform those tasks on its behalf within that purpose.',
    'This license does not grant ownership of your work or authorize selling it, unrelated advertising use, or licensing it for training unrelated general-purpose AI models. AI assistance and similarity processing must remain within the explained feature purpose, lawful permissions and applicable audience rules. Separate permission is needed for a new use outside this license.',
    'The license ends for removed content when Rora no longer needs a copy for these service purposes, except for a limited period reasonably necessary to complete removal, maintain permitted continuity or meet a documented legal or evidence obligation. It does not make current deletion defects acceptable or create an indefinite right to use removed work.',
    'Where you intentionally publish a collaborative or continuing work, the specific persistence and attribution choice shown before that publication or a transfer governs the permitted continuation: {{content.approved_continuity_rule}}. Rora will not treat account deletion or owner succession as an automatic transfer of your copyright. Independent copies made by recipients, lawful quotations and material retained under law may remain.'
], 'Q-04 Q-07', UNRESOLVED)

section('terms','T7','Rora materials and third-party rights', 'FL-creation FL-publishing FL-media FL-seed FL-external','L-01',[
    'Rora and its licensors retain rights in the service’s software, design, names, logos and materials other than content owned by users or others. Subject to these Terms, you may use the service for its intended functionality. Applicable open-source or separately supplied licenses continue to govern the materials they cover.',
    'Do not copy branding in a way that implies an affiliation, remove required rights notices or use material beyond the permission supplied. Your ability to view or download an item does not give you ownership or an unrestricted right to republish it. Respect applicable copyright exceptions and other rights the law gives you.',
    'Externally sourced photographs, GIFs, music and other media can have source-specific conditions and personal, trademark or publicity rights that a copyright license does not settle. Rora is responsible for permissions needed for its own library and processing. A user’s warranty does not substitute for Rora obtaining permission from an image source.'
], 'Q-03 Q-07', UNRESOLVED)

section('terms','T8','AI-assisted features', 'FL-creation FL-embedding FL-seed FL-aesthetic FL-moderation FL-observer FL-aicost','F-07 F-18 F-20 L-01',[
    'Rora can use AI to help plan Verse structure, suggest names, compare images, support discovery, assist safety checks and analyze operational problems. These are different workflows with different inputs and providers. The Privacy Policy explains the information involved; a text setup feature does not imply that every other feature is text-only.',
    'Only submit inputs you are entitled to use for the explained purpose. Review generated suggestions before publishing or relying on them. Outputs can be inaccurate, offensive, similar to existing work or unsuitable for a particular use. Rora does not guarantee originality, exclusive ownership, legal clearance or fitness of an AI suggestion.',
    'AI assistance does not excuse prohibited conduct or expand the content license in T6. Do not use it to create abusive intimate images, exploit children, impersonate for deception, infringe rights or bypass safety protections. Operational AI advice is not itself authority to take action against an account.'
], 'Q-03 Q-07', UNRESOLVED)

section('terms','T9','Community standards', 'FL-maincontent FL-mainmsg FL-versemsg FL-publishing FL-ownership FL-media FL-moderation FL-external','F-15',[
    'These standards apply to profiles, messages, media, names, links, authored work and conduct affecting Rora communities. We consider context, severity, intent where reasonably evident, impact and relevant history. Good-faith criticism, journalism, education, recovery discussion, counterspeech and lawful artistic expression are not automatically violations merely because they discuss a difficult subject.',
    'Harassment and threats: do not stalk, threaten, sexually harass, coerce or coordinate abuse against someone, including across Verses. Repeated unwanted contact and intimidation are prohibited. Disagreement or criticism alone is not harassment.',
    'Hate and serious violence: do not promote violence, dehumanizing abuse or targeted hatred against people based on protected characteristics, recruit for violent extremist activity or assist serious violence. Contextual reporting or condemnation is assessed differently from praise, recruitment or instructions.',
    'Child exploitation: do not create, request, possess for distribution, distribute or facilitate child sexual abuse or exploitation material, including prohibited synthetic depictions; grooming, sextortion and trafficking are forbidden. Nonsexual family photographs or legitimate discussion of child protection are not prohibited merely for involving children.',
    'Intimate-image abuse: do not share or threaten to share intimate material without the depicted person’s consent, including deceptive or synthetic intimate images, voyeuristic material or coerced sexual content. A claim of copyright ownership does not establish the depicted person’s consent.',
    'Privacy and doxxing: do not expose private identifying, location, contact, financial, medical or intimate information to harm, intimidate or intrude on someone. Do not maliciously reveal private conversations or link personas to expose someone. This does not prevent a necessary good-faith report to Rora, an adviser or a competent authority.',
    'Self-harm and dangerous acts: do not encourage, instruct or coerce suicide, self-injury, dangerous challenges or eating-disorder behavior. Support, recovery and responsible discussion are allowed when they do not promote harmful acts.',
    'Fraud and deception: do not phish, steal credentials, run scams, deceptively impersonate an official service, fake endorsements or mislead people about a transaction or benefit. Pseudonyms, fiction and clearly identified parody are different from impersonation used to deceive.',
    'Spam and system abuse: do not send disruptive bulk content or invitations, artificially manipulate engagement, organize abusive false reports, evade a restriction, distribute malware or bypass access and privacy controls. Reporting in good faith is not abuse merely because a report is unsubstantiated.',
    'Illegal transactions: do not use Rora to sell, arrange or facilitate unlawful goods or services, exploitation or other criminal activity. Lawful discussion, reporting and prevention of such activity are assessed in context.',
    'Rights infringement: do not submit material that unlawfully infringes copyright, trademarks, privacy or publicity rights, falsely claim another creator’s work or remove required license information. We consider lawful exceptions and counterclaims through the appropriate process.',
    'Owner integrity: do not use membership or moderation powers for coercion, undisclosed influence, deceptive rule changes, private-information misuse or retaliation against legitimate complaints. Local preferences do not override these standards.',
    'Automation and access: do not scrape or collect data through unauthorized or abusive automation, overload the service, evade technical limits or create bots that deceive or intrude on users. This does not prohibit assistive technology, authorized integrations, responsible vulnerability reporting or conduct that applicable law protects.',
    'Adult sexual material: the proposed launch rule prohibits pornographic or sexually explicit adult content and environments. Nonsexual nudity in art, health or education is assessed in context. This rule requires an express owner decision before release: {{community.adult_content_rule}}.'
], 'Q-02 Q-06 Q-07', UNRESOLVED)

section('terms','T10','Enforcement and safety decisions', 'FL-moderation FL-maincontent FL-versemsg FL-ownership FL-admin','F-15 F-18',[
    'Rora may remove or limit content or its distribution, restrict a feature, change membership or permissions, suspend an account or end access where reasonably necessary to address a violation, a serious safety or security risk, fraud, an eligibility issue or a legal requirement. Measures should be proportionate to the circumstances; serious or repeated violations can justify stronger action.',
    'Reports, automated tools, rules and human review can contribute to decisions in different workflows. We do not promise that every item is reviewed in advance or that every decision has the same process. Owners may take separate local actions within their permissions.',
    'Where appropriate and required, we will explain the main reason for a platform restriction and available review options. We may limit details or act urgently where notice would create a safety risk, compromise an investigation, reveal protected information or conflict with law. Relevant evidence may be retained under a documented purpose and retention rule.'
], 'Q-02 Q-06', UNRESOLVED)

section('terms','T11','Reporting and requesting review', 'FL-moderation FL-support FL-admin','F-15 F-16',[
    'Use the relevant in-product report control or the public Contact route at {{operator.monitored_safety_email}}. People without an account, and people whose accounts are incomplete or restricted, may report concerns. You do not have to obtain an owner’s permission before reporting a platform safety or rights issue.',
    'Identify the account, content or location, explain the concern and supply only relevant evidence. Keep a reference to the report. Do not send passwords, verification codes or illegal images. We may request additional context or proportionate evidence of your authority to act for another person.',
    'If you believe a platform decision is mistaken, use an available appeal route or contact us with the decision reference, the reason for disagreement and relevant new information. Local membership disputes and platform enforcement can have different reviewers. The approved review procedure is {{operations.review_route_and_scope}}; we will not promise a fixed result or universal response time.',
    'We may need to share limited report information with a reviewer, the affected party or a competent authority where required or appropriate to assess the matter. We cannot promise absolute anonymity. Good-faith reports are welcome; knowingly fabricated evidence or abusive reporting can violate these Terms.'
], 'Q-01 Q-02 Q-06', UNRESOLVED)

section('terms','T12','Copyright complaints and counter-notices', 'FL-maincontent FL-publishing FL-media FL-seed FL-moderation FL-support','L-01',[
    'To report alleged copyright infringement, identify the protected work and the specific location of the material on Rora, explain your rights or authority, and provide contact information. Use {{copyright.designated_agent_and_contact}} for a formal notice where the US notice-and-takedown process applies, or Contact for other rights concerns. The registered-agent details must be confirmed before Rora represents that it uses that process.',
    'A US statutory notice should include a physical or electronic signature; identification of the work, or a representative list where appropriate; identification and location of the allegedly infringing material; adequate contact information; a good-faith statement that the disputed use is not authorized by the rights holder, its agent or law; and a statement of accuracy and authority made under penalty of perjury.',
    'Where an eligible US counter-notice is available, it should identify the removed material and its former location, include your signature and contact details, state under penalty of perjury your good-faith belief that removal resulted from mistake or misidentification, and include the required federal-court jurisdiction and service-of-process consent. For a US address, that is the federal district for your address; outside the US, it is a district where the service provider may be found. Counter-notice information may be forwarded to the original claimant.',
    'Under the applicable US statutory procedure, restoration follows the required ten-to-fourteen-business-day process unless the claimant gives the required notice of court action. Separate lawful safety or Terms restrictions can still apply. Rora’s proposed repeat-infringer policy permits termination in appropriate circumstances, accounting for valid counter-notices, errors and relevant history. Deliberately false notices can have legal consequences.',
    'Privacy violations and nonconsensual intimate imagery can be reported independently of copyright. You do not need to own copyright to use the safety route in T13.'
], 'Q-01 Q-02 Q-06', UNRESOLVED)

section('terms','T13','Intimate images, child safety and urgent harm', 'FL-maincontent FL-mainmsg FL-versemsg FL-media FL-moderation FL-support','F-01 F-15',[
    'Report nonconsensual intimate imagery, including synthetic depictions, through the public route {{operations.intimate_image_removal_route}}. You may report as the depicted person or an authorized representative without an account or a copyright claim. Identify the location, describe why the depiction is nonconsensual and provide the declaration, signature and safe contact details needed for a valid request under the applicable process. Do not re-upload the intimate image to a public report.',
    'Where the US TAKE IT DOWN Act covers the service and request, Rora must remove the covered depiction as soon as possible and within forty-eight hours of a valid request and make reasonable efforts to identify and remove known identical copies. Other laws may impose additional duties. The approved intake page must explain the required request elements and route an urgent case to an accountable responder.',
    'Report suspected child sexual exploitation using {{operations.child_safety_route}}. Do not download, reproduce or email suspected illegal images. Provide locations and non-graphic context instead. Rora will make legally required reports and preserve required evidence when the applicable statutory conditions are met; that does not mean indiscriminate monitoring or indefinite retention of all content.',
    'If someone is in immediate danger, contact the appropriate local emergency services. Rora is not an emergency response service. You can also notify {{operations.urgent_safety_contact}} with enough location and context to identify material on Rora. Reports, valid legal orders and urgent safety incidents require separate handling and applicable deadlines.'
], 'Q-01 Q-02 Q-06', UNRESOLVED)

section('terms','T14','Connections, external services and calls', 'FL-oauth FL-connectors FL-calls FL-external FL-media','F-17',[
    'Optional sign-in providers, connected accounts, GIF search, remote media and calls may involve another provider’s service and terms. Review the permissions and information shown when you enable or use a feature. Availability can depend on configuration, the provider and the environment.',
    'Disconnecting in Rora may not revoke every permission at the provider or erase information previously received. You may need to use the provider’s own controls. Calls involve participant and network information and media delivery where enabled; these Terms do not announce recording, transcription or end-to-end encryption as existing universal features.',
    'Rora does not control independent services, their content or availability, but remains responsible for its own obligations, including how it integrates a service and handles information. A third-party link is not an endorsement or an exemption from mandatory consumer or privacy law.'
], 'Q-03', UNRESOLVED)

section('terms','T15','Beta features and service changes', 'FL-creation FL-aesthetic FL-signals FL-infrastructure','F-14 F-17 F-19',[
    'Rora includes beta features. Functionality, discovery results and available Verse experiences can change, and bugs or interruptions can occur. Keep your own copy of authored work that matters to you; Rora does not guarantee uninterrupted access or a particular backup or restoration outcome.',
    'We may make reasonable changes to maintain, secure, improve or lawfully operate the service. Where a change materially disadvantages you, we will provide appropriate notice and any remedy or opportunity to stop using the affected feature that applicable law requires. Urgent safety, security or legal changes may need to take effect sooner.',
    'A development clause does not authorize undisclosed new uses of existing content or personal information. New paid features, materially different AI processing, audience changes or independent data uses must receive the appropriate information, permissions and choices before they begin.'
], 'Q-07 Q-08 Q-09', UNRESOLVED)

section('terms','T16','Leaving, deletion and continuing works', 'FL-ownership FL-maincontent FL-publishing FL-media FL-deletion FL-personadelete','F-04 F-05 F-09 F-15',[
    'You can stop using Rora. Leaving a Verse, deleting its persona, removing content, archiving a Verse, transferring ownership and deleting your account are separate actions. Each has the effects shown by its supported workflow; none should be understood as a universal erasure command.',
    'Account deletion normally includes a thirty-day hold and cancellation option. Ownership can block the normal path; a force-delete option can leave an environment ownerless and dormant. Purging after the hold can be delayed or partially fail. Contact us about an unresolved request or remaining information, including when you cannot sign in.',
    'Before handing over a Verse, consider the rights in its published work and the information accessible to the recipient. Transfer of administration does not transfer authorship, another person’s account or unrestricted rights in member content. The approved publication and continuity rule in T6 governs any continuing use of owner-authored work.',
    'Content may remain available through an allowed continuing publication, a retained conversation context, another person’s copy or a lawful evidence requirement, depending on the action and permissions. Copies in storage, caches, backups, logs and providers require separate cleanup. Rora will not describe a completed hold or a hidden item as proof that every copy has been erased.'
], 'Q-04 Q-06 Q-07', UNRESOLVED)

section('terms','T17','Suspension and termination', 'FL-session FL-age FL-ownership FL-moderation FL-deletion','F-06 F-09 F-15',[
    'We may suspend or terminate access for serious or repeated Terms violations, an unresolved eligibility issue, a material safety or security risk, fraud, or a legal requirement. The action and its scope should be proportionate. A temporary restriction may be used while relevant facts are assessed.',
    'Where appropriate and legally required, we will give reasons and a route to request review. Urgent action or a lawful restriction on notice may prevent advance explanation. Effects on membership, ownership, published work and stored information depend on the action and the rules in T6 and T16.',
    'A restriction does not remove applicable privacy, consumer or other legal rights. Public legal, contact and rights information should remain accessible without accepting a new version merely to read it or seek help. You may contact us about exit or recovery options that cannot be completed in the interface.'
], 'Q-02 Q-06 Q-07', UNRESOLVED)

section('terms','T18','Fees, backers and future offers', 'FL-commercial FL-infrastructure','F-17',[
    'The inspected account service is offered without an ordinary subscription charge. Existing backer codes, reservations, referral arrangements and entitlements are separate commitments. The verified commitments preserved by this release are {{commercial.existing_backer_and_other_commitments}}.',
    'If Rora introduces a paid feature, subscription, advertising service or other transaction, the price, billing and renewal conditions, cancellation and refund information, and applicable additional terms must be presented before you agree to that transaction. These Terms do not authorize an unspecified charge or retroactively withdraw an existing entitlement.',
    'Any mandatory consumer rights continue to apply. A payment provider’s involvement would not remove Rora’s own responsibilities for an offer it makes.'
], 'Q-02 Q-08', UNRESOLVED)

section('terms','T19','Service responsibility and liability', 'FL-infrastructure FL-calls FL-maincontent','',[
    'Rora will provide the service with the care and responsibility required by applicable law. Beta status does not remove mandatory rights. We cannot guarantee that every feature will be uninterrupted, error-free, compatible with every device or suitable for every purpose, or that every user’s content is accurate or lawful.',
    'Nothing in these Terms excludes liability that cannot lawfully be excluded, including applicable liability for fraud, deliberate misconduct, death or personal injury caused by negligence, or mandatory consumer remedies. Your statutory rights are preserved.',
    'The proposed baseline does not add a fixed monetary liability cap, a blanket exclusion of all indirect loss or a user indemnity. Responsibility for loss is determined under applicable law, including causation, foreseeability and any lawful duty to reduce loss. Any jurisdiction-specific allocation requires separate review and clear text before publication: {{legal.approved_liability_position}}.'
], 'Q-01 Q-02 Q-08', UNRESOLVED)

section('terms','T20','Disputes and other contract provisions', 'FL-support FL-commercial','F-16',[
    'Please contact {{operator.monitored_legal_email}} with a description of a dispute and the resolution you seek so that it can be considered. This request does not prevent urgent relief, a complaint to a regulator or use of a court or other remedy available under law. The law and venue approved for the operator and offered markets are {{legal.governing_law_and_venue}}; any choice must preserve mandatory consumer protections and available forums.',
    'These proposed Terms do not introduce mandatory arbitration, a class-action waiver or a requirement to compensate Rora for every claim involving your account. If part of the agreement is unenforceable, the remaining provisions apply to the extent the law permits. A delay in exercising a right does not by itself waive it.',
    'You may not assign this account agreement without our permission, except where applicable law permits it. Rora may transfer the agreement with a legitimate transfer of the service only where your protections are preserved and required notice is given. A Verse ownership transfer is governed separately by T3 and T16.',
    'Rora may send relevant notices through the account, the service or available contact information, with additional delivery where law requires. These Terms and clearly applicable feature terms form the agreement about the service; they do not replace mandatory rights or separate commitments that remain binding.',
    'If you voluntarily suggest an improvement, Rora may consider and use that suggestion to improve the service without owing compensation merely for the suggestion. This does not transfer ownership of your authored work, license confidential reports for publication or authorize unrelated use of personal information.'
], 'Q-01 Q-02 Q-07 Q-08', UNRESOLVED)

section('terms','T21','Updates and historical versions', 'FL-signup FL-support FL-admin','F-08 F-16',[
    'The effective date and version appear at the beginning of these Terms. Historical versions will be available from the legal history page with their dates. A source snapshot or review draft does not establish what a user accepted.',
    'For a material change, Rora will explain the important differences and provide notice and renewed affirmative agreement where required before applying the change to you. We will not record that you agreed to a version you were not shown. If you do not agree, you can read the legal information, seek help and exercise applicable rights; continued access to affected account features may depend on agreement to the applicable Terms.',
    'On termination, only provisions needed for their stated purpose survive, such as existing lawful claims, applicable dispute rules, and the limited content permissions or retention obligations expressly described in T6 and T16. Survival is not an indefinite license for unrelated use. The approved release notice, transition and exit arrangements are {{release.notice_assent_and_exit_plan}}.'
], 'Q-06 Q-07 Q-09', UNRESOLVED)

# Completion pass: retain the original section/flow declarations as provenance,
# then apply the current authoritative publication copy.
import runpy
runpy.run_path(str(OUT/'completion-overrides.py'))['apply'](docs)

for key, doc in docs.items():
    (OUT/'drafts'/f'{key}.json').write_text(json.dumps(doc, indent=2, ensure_ascii=False)+'\n')
    lines=[f'# {doc["title"]}', '', f'**Completion candidate — not in force. Prepared {doc["prepared"]}. Publication details and the release are recorded separately.**', '',
           '## Contents', '']
    lines += [f'- [{s["code"]} — {s["title"]}](#{s["id"]})' for s in doc['sections']]
    for s in doc['sections']:
        lines += ['', f'<a id="{s["id"]}"></a>', f'## {s["code"]} — {s["title"]}', '']
        for b in s['blocks']:
            lines += [f'<!-- claim {b["id"]} -->', b['text'], '']
    (OUT/'drafts'/f'{key}.md').write_text('\n'.join(lines))
    print(key, len(doc['sections']), 'sections;', sum(len(s['blocks']) for s in doc['sections']), 'mapped paragraphs')
