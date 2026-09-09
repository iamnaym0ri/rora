# Rora MVP policy review — 6 September 2026

**Assessment: a useful, readable foundation, with Contact the strongest page and the currently selected Privacy Policy needing the most work. The three pages do not yet establish readiness for a broad public launch.** This is a practical document and source review, not a legal opinion or certification of the deployed service.

## What was reviewed

The app selects its policies through [currentLegal.js](../../rora-frontend/src/pages/legal/currentLegal.js) and renders them through [CurrentPolicy.jsx](../../rora-frontend/src/pages/legal/CurrentPolicy.jsx). The current entries in [the shared catalog](../../shared/legal/catalog.json) are:

| Page | Selected version | Scope |
| --- | --- | --- |
| Terms of Service | `2026-03-12`, `terms:2026-03-12:0fd2e027afe65b6a` | All 14 sections read |
| Privacy Policy | `2026-09-05`, `privacy:2026-09-05:067c5d437baa43d7` | All 12 sections read |
| Contact | [Current Contact.jsx](../../rora-frontend/src/pages/Contact.jsx) | All 5 sections read |

Fuller replacement drafts already exist. The [earlier completion report](legal-completion-2026-09-06/completion-report.md) explicitly says they are candidates, not published or in force. Their presence does not change the text selected by the current app. Their release plan also records unresolved implementation and operational prerequisites; this review does not override those prerequisites.

The existing [owner decisions](legal-completion-2026-09-06/owner-decisions.md) record individual operation from Texas and worldwide intent. Those are project-recorded facts, not independently verified facts. Geographic applicability needs a targeted assessment; a Texas location alone does not determine every obligation to users elsewhere.

## What works well

**Terms:** concise, understandable sections covering eligibility, account security, user ownership, prohibited conduct, enforcement, third parties, beta availability, termination, and contact. Keeping ownership with users and explaining the technical content license are good starting points. There is no need to make every section longer merely to resemble a large platform.

**Privacy:** explicitly identifies birthdays, messages, attachments, profile information, cookies, and provider categories. Saying birthdays are not public answers a real signup concern. The warning about external media exposing IP/request information is useful and more specific than generic privacy boilerplate. Security wording avoids promising an impossible guarantee.

**Contact:** gives a named support role, a consistent domain email, instructions usable without an account, proportionate identity checks, birthday corrections, privacy requests, copyright reports, and intimate-image removal instructions. It discourages sending credentials, identity documents without discussion, and illegal imagery. It also accurately separates an ordinary copyright inbox from a claim of completed DMCA registration.

## Priority findings

| Priority | Finding | Evidence and practical next step | Status |
| --- | --- | --- | --- |
| High | Privacy does not explain the current account-deletion design | Privacy §9 only describes contacting support for manual deletion. [SettingsDangerZone.jsx](../../rora-frontend/src/main/settings/components/SettingsDangerZone.jsx) describes in-app deletion, immediate hiding, explicit restoration within 30 days, and consequences for owned/transferred Verses. [The backend contract](../../backend-logic/roraArch/contracts/accountDeletion.js) defines the 30-day hold. Explain the deployed flow, retained copies and exceptions consistently. Code presence does not prove production cleanup works. | Confirmed documentation/code mismatch; deployment unverified |
| High | Personalization is missing from the described purposes | Privacy §3 lists operation, security, age checks, reliability and transactional email. [recommendationService.js](../../backend-logic/roraArch/services/recommendationService.js) contains activity signals, interest scoring and personalization controls. Explain which observations and inferred interests are actually used and what controls do. Separately verify any enabled AI processing and provider disclosures; this review does not establish that every AI path in the repository is running. | Confirmed coverage gap against the code |
| High | Public/private audiences are insufficiently explained | The current policy lists posts and messages but does not clearly distinguish public profiles/posts, Verse membership audiences, private conversations, moderators and operator access. Its sharing section focuses on providers. Add a short audience/access explanation grounded in actual permissions. Do not imply that a private audience means end-to-end encryption. | Confirmed document omission; detailed access audit outside scope |
| High | Retention and rights are too vague | Privacy §7 uses a broad necessity statement and an unspecified beta log-retention note. §9 gives only a brief location-dependent rights statement, while Contact offers substantially more detail. Describe retention by meaningful category with verified periods or concrete criteria, plus a clear request route and applicable complaint/appeal options. Do not invent precise expiry dates before cleanup is verified. | Confirmed document omission |
| High | The responsible legal operator is not clearly identified in the active policies | The active Terms and Privacy identify the brand and inbox; Contact identifies the handle. Provide legally adequate operator identity and contact details for the launch markets. Individual operation is possible; this is not an instruction to incorporate or publish a home address by default. | Confirmed document omission; adequate publication details unresolved in prior release plan |
| High | Contact promises need an operational check | Contact promises a request reference, explanation of action and removal within 48 hours after a qualifying intimate-image removal request, including reasonable efforts concerning known identical copies. Verify delivery, monitoring, timestamping, removal coverage, references and a backup arrangement for absences. The statement that support is not round-the-clock does not change the statutory clock where it applies. | Wording reviewed; mailbox, staffing and removal operations unverified |
| Medium | Terms need clearer boundaries around user content and account closure | §4 includes messages and grants a license to operate and improve the service without saying clearly how audiences constrain it or when it ends. §10 does not explain recovery, deletion, administrative Verse handovers or review of enforcement decisions. Clarify these concepts and link directly to the relevant Contact sections. | Confirmed document omissions |
| Medium, with counsel review | Liability and change clauses should be reviewed for the intended markets | The active Terms combine broad disclaimers, a greater-of-$100-or-prior-payments cap and acceptance of changes by continued use. Do not assume these have uniform enforceability or shield the operator from statutory duties. Address mandatory consumer rights, proportionate change notice and an appropriate dispute framework. Arbitration, class waivers and a larger amount of boilerplate are not automatically improvements. | Clause text verified; enforceability not determined |

The privacy-notice recommendation above is supported, conditionally for UK GDPR scope, by the [ICO disclosure guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/what-privacy-information-should-we-provide/): identity, purposes and lawful grounds, recipients, applicable transfers, retention periods or criteria, and rights. Naming every provider is not universally required; sufficiently specific recipient categories may be used. The ICO flags this guidance as under review following legislative changes. Ordinary recommendations should not automatically be described as legally significant automated decisions.

For UK consumer contracts, [CMA guidance](https://www.gov.uk/guidance/writing-a-fair-contract-for-customers) cautions against broad exclusions and unrestricted changes. That supports obtaining a focused review of the existing clauses; it does not establish that Rora's current cap is invalid everywhere or approve the replacement candidate's different allocation of liability.

## Age, reports and MVP scale

**The birthday field and agreement checkbox are useful, but not a universal transfer of responsibility to users.** For US COPPA, the FTC says a general-audience service may rely on a neutral self-declared age screen, while later knowledge that someone is under 13 changes its obligations. A terms restriction does not by itself determine whether a service is child-directed. Rora's chosen 16-year minimum is distinct from COPPA's under-13 scope. See the [FTC COPPA FAQ, particularly A.12](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions).

For an in-scope UK service, [Ofcom's children's access guidance](https://www.ofcom.org.uk/os-toolkit/child-access-assessment/childrens-access-assessment-tool) does not treat self-declared age or contractual restrictions as highly effective age assurance. Rora also intentionally admits 16–17-year-olds, so it should not describe itself as excluding all children. This does not mean every MVP must immediately buy an identity-check product; assess the service, countries and content first.

**The intimate-image section is a good start, but its visibility and delivery matter.** [FTC TAKE IT DOWN Act guidance](https://www.ftc.gov/business-guidance/resources/complying-take-it-down-act) says covered platforms must offer a clear removal process accessible to nonusers. Effective May 19, 2026, valid requests trigger removal within 48 hours and reasonable efforts to find and remove known identical copies in that period. Rora's user-content and messaging features warrant treating applicability as a serious launch question. Verify that affected users can discover the process near reporting/content flows, as well as through Contact. This review did not audit every reporting entry point.

**A copyright email is not the whole DMCA safe-harbor process.** If relying on the relevant protection, assess designated-agent registration and public details, repeat-infringer handling, notices and counter-notices. Lack of safe-harbor qualification does not automatically establish infringement liability. The [Copyright Office explains the conditions](https://www.copyright.gov/512/).

**Size affects some rules, but “MVP” is not a blanket exemption.** For example, the [Texas Attorney General](https://www.texasattorneygeneral.gov/consumer-protection/file-consumer-complaint/consumer-privacy-rights/texas-data-privacy-and-security-act) explains that SBA-defined small businesses are generally exempt from that state's comprehensive privacy act, with an exception for selling sensitive data. This review does not determine Rora's qualification or infer that it sells data. Separately, the [FTC's consumer-privacy guidance](https://www.ftc.gov/business-guidance/privacy-security/consumer-privacy) emphasizes honoring the privacy promises a business makes.

## Recommended order

1. Reconcile the active Privacy Policy with the actual released data flows, deletion controls and retention practices. Reuse the existing prepared drafts and evidence rather than start another unrelated rewrite.
2. Resolve the operator publication details and focused liability/market questions already recorded in the release plan.
3. Verify the contact inbox and test a synthetic removal/rights request from intake through completion, including weekends or absences. Email-based handling can be practical at MVP scale when it is reliable and documented.
4. Finish the existing deployment and operational prerequisites before activating revised policies. Preserve the versioned agreement process and give appropriate notice of material changes.

Completion of this review means the selected documents were read, concrete source comparisons were made, and official guidance was checked. No policy, catalog entry, app behavior or production setting was changed. No messages or test emails were sent. Production deployment, inbox delivery, provider contracts, registration status and cleanup execution were not verified. The findings remain open; this report is not a new implementation completion claim.
