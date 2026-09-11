# In-effect legal documents — excerpts used for the document-to-behavior comparison

Source: `shared/legal/catalog.json` (`current`), served at https://rorasocial.com/terms and /privacy; the database `legal_current_documents` row points at the same ids.

## Privacy Policy `privacy:2026-09-05:067c5d437baa43d7` (12 sections)

- **Information We Collect**: "Account information: email, username, display name, date of birth, and authentication identifiers. Your date of birth is not displayed on your public profile." Profile photo/banner/bio; "Content you create: posts, messages, attachments, and related metadata."; "Usage/device data: logs for security/debugging and basic device/browser data."; "Cookies: session cookies and security cookies (for example CSRF protection)."
- **How We Share Information**: "We share information only as needed to operate the service, including with service providers that help us run Rora. Infrastructure/hosting providers (application, database, and storage). Email delivery providers for verification and security emails. OAuth providers when you choose those sign-in methods. Real-time communications providers for voice/video features. GIF providers when you search for GIFs." (No provider is named; no AI/model provider is mentioned.)
- **Data Retention**: "We retain information as long as needed to provide the service and comply with legal obligations. We may delete or anonymize data when it is no longer needed. Beta note: certain event logs and activity streams may be retained for limited periods based on operational needs."
- **Your Choices and Rights**: "You can request account deletion by contacting us (beta: manual processing)."
- **Children's Privacy**: "The service is not intended for children under 16. We do not knowingly collect personal information from children under 16."
- **Contact**: rora-contact@rorasocial.com.

## Terms of Service `terms:2026-03-12:0fd2e027afe65b6a` (14 sections)

- **Eligibility**: "You must be at least 16 years old to use the service. If you are under 18, you represent that you have permission from a parent or legal guardian where required by law."
- **User Content**: ownership retained; worldwide non-exclusive licence to host/store/reproduce/modify (technical)/display.
- **Community Rules and Prohibited Conduct**: harassment, hate, threats; "Illegal content, sexual content involving minors, or non-consensual sexual content"; doxxing; spam/scraping; malware; "Circumventing blocks, privacy settings, or access controls. We may remove content, restrict features, or suspend/terminate accounts for violations."
- **Termination**: suspend/terminate on violation, risk or abuse.
- **Limitation of Liability**: capped at the greater of $100 or amounts paid in 12 months.
- No section on reporting mechanics, appeals, moderation timelines, or a governing-law clause was found by keyword search ("appeal", "report", "govern" absent).

## Upcoming (not in effect) `terms r5` / `privacy r6`

The upcoming privacy r6 carries the AI-assisted Verse setup disclosure ("sends the brief and relevant setup information you submit to the configured model provider … uses OpenAI for text setup") and a child-safety/urgent-harm section; `release.json` shows `activationAllowed:false` with 10 of 14 requirement flags still false.
