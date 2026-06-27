# Rora Recipe Definition: `editorial_journal.reader`

## 0. Recipe Summary

`Reader` is the first production recipe for the `editorial_journal` archetype.

It is a quiet, official-feeling publishing and archival Verse for essays, papers, PDFs, text files, research notes, source links, and longform written work. It should feel like a stylish archive, small journal, research shelf, independent publication, or clean institutional reading room.

The recipe is not a social feed, not a chat community, not a flashy media wall, and not a generic file dump. Its value is clarity, authorship, categorization, durable reading, and organized reference.

The user promise:

> Create a polished publishing archive where written works, papers, PDFs, sources, and author references can live in a structured, readable Verse.

## 1. Owning Archetype

Archetype:

```txt
editorial_journal
```

Recipe key:

```txt
reader
```

Display name:

```txt
Reader
```

Possible user-facing subtitle:

```txt
A clean publishing archive for papers, essays, PDFs, notes, and references.
```

Primary posture:

```txt
publishing-first
reader-first
archive-first
text-heavy
official but still Verse-native
```

## 2. Product Identity

Reader is for people or groups who want to publish, preserve, organize, and share written material.

It should support use cases like:

```txt
- personal essay archive
- research paper shelf
- student/founder writing archive
- small journal
- independent magazine
- public reading room
- PDF/document collection
- source-backed knowledge archive
- author portfolio for written work
- project documentation journal
- manifesto / paper repository
```

The emotional feel should be:

```txt
quiet
serious
textural
official
archival
trustworthy
minimal
scholarly
calm
slightly mysterious
still clearly part of Rora
```

It should not feel:

```txt
flashy
gamified
trend-driven
chatty
meme-like
social-media heavy
dashboard-like
corporate SaaS sterile
```

## 3. Core Concept

A Reader Verse is a structured publishing room.

The center of the experience is a readable archive of published works. Each work should feel like a document with authorship, topic, source/reference context, and optional file/resource attachments.

The recipe must make written content feel durable and intentional.

A Reader Verse should answer these questions instantly:

```txt
What is this publication/archive about?
Who writes or curates it?
What are the major topics?
What is the newest piece?
What are the most important works?
Where are the PDFs/files/sources?
How do I read or share this?
```

## 4. MVP Product Boundary

Reader should remain lightweight for the first implementation.

MVP should include:

```txt
- Reader-first landing surface
- Author/publication profile header
- Works index
- Topic/category organization
- Text-heavy post/article cards
- PDF/file/link resource attachment through verse.library
- Source/reference section through Verse Resources
- Owner setup checklist
- Simple empty states
- Shareable works/archive
- Mobile-readable layout
```

MVP should not include yet:

```txt
- full issue lifecycle
- peer review workflows
- commenting threads
- chat
- complex editor roles
- citation graph database
- DOI-like identifiers
- paid subscriptions
- ranking algorithms
- article-level resource scopes
- issue/<issueId> resource scopes
- article/<postId> resource scopes
- custom PDF annotation system
- advanced search engine
```

The first version should be powerful because it is clean, not because it is bloated.

## 5. Primary User Types

### 5.1 Owner / Curator

The owner creates the Reader Verse and defines its identity.

Owner needs to:

```txt
- name the archive/publication
- write a short description
- set author/curator profile details
- publish or import first written works
- organize topics/categories
- attach useful resources
- feature important works
- share the Verse externally
```

### 5.2 Author

For MVP, owner and author can be the same person. Multi-author support can exist only if current platform identity/subaccount systems already support it cleanly.

Author identity should include:

```txt
- display name
- short bio
- optional avatar
- optional links
- optional credentials/context
- associated works
```

Do not overbuild author roles unless already available.

### 5.3 Reader / Member / Visitor

The reader needs to:

```txt
- understand what the archive is about
- browse latest works
- browse by topic
- open and read a work
- access related PDFs/files/links
- share the archive or a work
- optionally save/bookmark if existing platform behavior supports it
```

No chat should be required. Reader is intentionally quiet.

## 6. Main Recipe Surfaces

Reader should have a small number of strong surfaces.

### 6.1 Archive Home

The Archive Home is the main landing surface.

It should contain:

```txt
- publication/archive title
- short description
- author/curator identity
- latest work
- featured works
- topic/category navigation
- resource/reference shelf entry
- simple archive stats if available
```

Possible stats:

```txt
- number of works
- number of topics
- number of resources
- last updated date
```

Stats should be subtle, not gamified.

### 6.2 Works Index

The Works Index is the core browsing surface.

It should list published works as readable cards.

Each work card should support:

```txt
- title
- excerpt/summary
- author
- topic/category
- published date
- reading time if easy
- attachment indicator if resources/files exist
- visibility indicator if relevant
- share/open action
```

Sort for MVP:

```txt
latest only
```

Optional filters:

```txt
- topic/category
- author, only if multi-author support is already clean
- attached resources/PDFs, only if easy
```

Do not add complex search unless existing search can be reused safely.

### 6.3 Reader View

The Reader View is the single-piece reading surface.

It should prioritize typography and focus.

It should include:

```txt
- title
- subtitle/deck if available
- author block
- publication date
- topic/category
- body text or embedded readable content
- related resources
- source links
- attached PDFs/files
- share action
- back to archive/index
```

The Reader View should feel calm and official. Wide enough to read, narrow enough to feel intentional.

No comment section for MVP unless the existing post system forces it. If comments exist globally, they should be visually minimized or intentionally hidden for Reader recipe MVP.

### 6.4 Author / Curator Profile

Reader needs a simple author/publication identity layer.

This can be a profile panel or header section, not necessarily a new route.

It should include:

```txt
- author or publication name
- short bio
- avatar or mark
- external links
- areas of focus
- featured works
- resource/reference link
```

This profile should feel like:

```txt
front matter
journal masthead
researcher card
archive identity block
```

Not like a social media profile.

### 6.5 Reference Shelf / Resource Library

Reader should integrate with Verse Resources through `verse.library` first.

The shelf should be visible as a supporting archive section, not the main content database.

It can hold:

```txt
- PDF papers
- source documents
- external links
- citations
- text files
- downloadable files
- reading lists
- editorial guidelines
- author notes
- datasets, if file support already allows
```

Resource visibility should follow existing resource visibility rules:

```txt
owner_only
members
public
```

The Reader recipe should not require new resource scopes for MVP.

## 7. Content Model Definition

Reader content should be understood as “works.”

A work can be represented using existing post/feed substrate if that is the current system’s most stable content primitive.

A work may be:

```txt
- essay
- paper
- article
- note
- text file summary
- PDF entry
- publication update
- archival entry
```

For MVP, avoid creating a separate `works` table unless Codex determines the current system cannot support the required behavior.

Ideal work fields:

```txt
- title
- body or description
- excerpt/summary
- topic/category
- author/subaccount
- published date
- visibility
- attached resource references, if existing linking supports it
- cover/thumbnail optional, not required
```

Reader should not depend on images.

If a cover image exists, it should be subtle and optional.

## 8. Topic / Category System

Reader needs categorization. This is central to making it feel like an archive instead of a reverse-chronological dump.

MVP topic behavior:

```txt
- owner can define starter topics through setup/starter structure
- works can be grouped visually by topic if existing metadata supports it
- if no true metadata exists, topics can initially be represented through starter categories/tags in recipe configuration or post labels
```

Suggested default topics for starter setup:

```txt
- Essays
- Papers
- Notes
- References
- Updates
```

Alternative topic presets:

```txt
Research Archive:
- Papers
- Sources
- Notes
- Literature
- Drafts

Independent Journal:
- Essays
- Letters
- Reviews
- Field Notes
- Announcements

Project Archive:
- Documentation
- Decisions
- References
- Reports
- Changelog
```

Do not create an overbuilt taxonomy engine in MVP.

The archive only needs enough topic structure to make the Reader Verse feel organized.

## 9. Resource Integration Rules

The resource rule for Reader MVP:

```txt
Use verse.library only.
```

No new resource scope should be added unless Codex identifies a hard runtime need.

Allowed MVP resource behavior:

```txt
- owner adds resources to Verse Library
- resources are shown in a Reference Shelf / Archive Materials section
- work cards can indicate that supporting resources exist only if the current system can map them safely
- Reader View can show general archive resources or manually linked resources if existing content model supports links
```

Avoid for MVP:

```txt
article/<postId>
publication_piece/<pieceId>
issue/<issueId>
reader/main
source/<sourceId>
```

These can be future upgrades only after entities and lifecycle rules exist.

Resource Core must remain a library/materials system, not the primary content store.

Primary works should remain posts/articles/feed items or an existing stable content primitive.

## 10. Creation Flow

When creating a Reader Verse, the owner should answer simple setup questions.

Suggested setup fields:

```txt
- Archive/publication name
- Short description
- Author/curator name
- Author bio
- Primary use case
- Topic preset
- First work intention
- Resource starter pack preference
```

Primary use case options:

```txt
- Personal writing archive
- Research paper archive
- Independent journal
- Project documentation
- Public reading room
- Small publication
```

Starter structure should generate:

```txt
- empty archive home
- default topics
- author/profile section
- first-work prompt
- reference shelf
- setup checklist
```

## 11. Setup Checklist

Reader should have a very practical owner checklist.

Suggested checklist:

```txt
1. Add archive description
2. Complete author/curator bio
3. Choose topics
4. Publish first work
5. Add first PDF/link/source to Reference Shelf
6. Feature an important work
7. Share the Reader Verse
```

The checklist should be visible but not intrusive.

It should help the owner turn an empty Verse into a credible archive fast.

## 12. Empty States

Empty states are crucial because a publishing archive can look dead if there is no content.

### Empty Archive Home

Copy direction:

```txt
This Reader Verse is ready for its first work.
Add an essay, paper, PDF, or reference to begin building the archive.
```

Primary actions:

```txt
- Publish first work
- Add resource
- Edit archive profile
```

### Empty Topic

Copy direction:

```txt
No works filed here yet.
Use this topic for related papers, notes, essays, or references.
```

Primary action:

```txt
Add work to this topic
```

### Empty Reference Shelf

Copy direction:

```txt
No references yet.
Add PDFs, links, source files, or reading materials that support this archive.
```

Primary actions:

```txt
Add PDF
Add link
Add text note
```

## 13. Visual / UX Direction

Reader should feel official, quiet, and archival.

Design posture:

```txt
- typography-led
- restrained contrast
- spacious margins
- soft cards or paper-like panels
- minimal icons
- clear hierarchy
- no flashy gradients as primary identity
- subtle Verse atmosphere
```

Possible visual metaphors:

```txt
reading room
archive shelf
journal masthead
research dossier
institutional note system
small independent press
```

Avoid:

```txt
busy social feed cards
neon creator dashboard
heavy chat rails
oversized reaction UI
gamified badges
trending-heavy language
```

## 14. Layout Policy

Base archetype posture:

```txt
one-region center reader
```

Reader should preserve this.

Desktop layout:

```txt
centered archive column
optional slim contextual side area only if existing region policy allows
```

Mobile layout:

```txt
single-column
archive header
topic chips
latest/featured works
reference shelf
```

Do not introduce a three-region layout for Reader. That would violate the quiet reading posture.

## 15. Navigation Model

Reader should keep navigation simple.

Primary nav items:

```txt
- Archive
- Works
- Topics
- References
- About
```

If the platform expects fewer tabs, compress into:

```txt
- Archive
- References
- About
```

Topic navigation can live inside Archive or Works.

Do not add chat/community nav.

## 16. Recipe Capabilities

Suggested capabilities:

```txt
- Longform publishing
- PDF/file reference library
- Topic organization
- Author/curator profile
- Featured works
- Shareable archive
- Resource-backed references
- Minimal reader layout
```

Support-system capability language:

```txt
- Resource Library
- Content visibility
- Moderation/reporting
- Owner setup checklist
- Design controls
- Share routing
```

Do not advertise capabilities that are not implemented.

## 17. Primitive Bindings

Possible primitive bindings, only if they already exist safely:

```txt
- Resource Library
- Design Primitive
- Setup Checklist
- Feed/Post substrate
- Share routing
- Profile/Subaccount identity
```

Avoid binding:

```txt
- Chat primitives
- Prompt Engine, unless used only for owner writing prompts
- Cadence systems
- Gathering systems
- Discovery rail
```

Reader should not become an engagement machine.

It is a publishing archive.

## 18. Starter Variants

Reader can have a small number of variants.

### Variant A: `research_archive`

For academic, technical, or source-backed writing.

Default topics:

```txt
- Papers
- Sources
- Notes
- Literature
- Reports
```

Tone:

```txt
formal
structured
reference-heavy
```

### Variant B: `independent_journal`

For essays, reflections, and small publications.

Default topics:

```txt
- Essays
- Letters
- Reviews
- Field Notes
- Updates
```

Tone:

```txt
literary
minimal
publication-like
```

### Variant C: `project_archive`

For documenting a project, build, or body of work.

Default topics:

```txt
- Documentation
- Decisions
- References
- Reports
- Changelog
```

Tone:

```txt
practical
clean
organized
```

These should be starter presets, not separate systems.

## 19. Owner Controls

Reader owner controls should be simple.

Required controls:

```txt
- edit archive title/description
- edit author/curator bio
- manage topics, if supported
- create/publish work
- feature/unfeature work, if existing system supports featured content
- add/manage resources
- set visibility
```

Optional later controls:

```txt
- issue grouping
- multi-author role management
- advanced topic taxonomy
- article-level attachments
- citation collections
```

## 20. Member / Reader Actions

Reader-side actions should be restrained.

Allowed actions:

```txt
- open/read work
- browse topics
- open resources
- download/access public files when permitted
- share work/archive
- save/bookmark if existing platform behavior supports it
```

Avoid for MVP:

```txt
- chat
- reactions as dominant UI
- comment threads as primary behavior
- leaderboards
- trending competitions
```

## 21. Data / Persistence Expectations

Codex should map this recipe onto existing systems first.

Preferred no-new-migration path:

```txt
- recipe catalog overlay
- presentation metadata
- compiler manifest output
- recipe instance persistence
- post/feed substrate for works
- existing resource library
- existing identity/subaccount profile behavior
```

Possible migration only if current system lacks a safe place for:

```txt
- topic/category metadata
- featured work metadata
- recipe starter structure persistence
```

Migrations should be avoided unless necessary for a product-grade Reader experience.

If topics can be represented in existing recipe config/starter structure or post metadata, use that first.

## 22. Verification Requirements

Reader is not complete unless these flows work:

```txt
1. Owner creates Reader Verse.
2. Owner sees archive setup checklist.
3. Owner completes author/curator bio.
4. Owner publishes first written work or archive entry.
5. Owner adds at least one PDF/link/text resource to verse.library.
6. Reader home shows archive identity and first work.
7. Works index shows the work with topic/category if available.
8. Reader View opens cleanly on desktop and mobile.
9. Reference Shelf shows the attached/general resources with correct visibility.
10. Share route opens the Reader Verse or work correctly.
11. Removed/archived resources do not appear incorrectly.
12. Non-authorized users cannot access private/member-only files.
```

## 23. Success Criteria

Reader succeeds if a stranger can enter the Verse and immediately understand:

```txt
- this is a publishing/archive space
- who or what it represents
- what topics it covers
- what to read first
- where the PDFs/files/sources live
- how to share it
```

It should feel good even with only one or two works.

That is important. A publishing archive starts empty. The design must make early-stage archives feel intentional, not dead.

## 24. Anti-Bloat Rules

Do not add:

```txt
- article-level resource scopes in MVP
- issue entities in MVP
- peer review systems
- chat rooms
- discovery rails
- scheduled publishing cadence unless already trivial
- new resource type
- new file access path
- new social graph logic
- new ranking system
```

Reader must be deep through structure, clarity, typography, and resource integration, not through unnecessary mechanics.

## 25. Future Upgrade Path

After MVP, possible upgrades:

```txt
- article-level resources
- issue/grouping system
- multi-author masthead
- citations/source graph
- public/private publication modes
- PDF preview reader
- import from markdown/PDF
- advanced search
- reading lists
- version history
- editorial review queue
```

These are explicitly future, not part of the first recipe build.

## 26. One-Sentence Definition

`Reader` is a quiet, stylish publishing archive for text-heavy works, papers, PDFs, references, and author-backed writing, designed to make a Verse feel like a durable reading room rather than a social feed.

## 27. Codex Mapping Task

Codex should read this recipe definition and map it onto the current Rora system.

Codex should identify:

```txt
1. Which existing systems can implement this immediately.
2. Which catalog/compiler files need recipe entries.
3. Which frontend blocks can be reused.
4. Whether existing post/feed substrate can represent Reader works.
5. Whether existing profile/subaccount data can represent author/curator profile.
6. Whether topics/categories can be supported without migration.
7. Whether featured works can be supported without migration.
8. How verse.library should appear inside Reader.
9. Whether any backend route/service changes are needed.
10. Whether any migrations are truly necessary.
11. What tests/verification steps prove the recipe works.
```

Codex should prefer reuse over new architecture.

Codex should not implement yet unless explicitly instructed.

The output should be a mapping report that separates:

```txt
- reusable systems
- required catalog changes
- required compiler/manifest changes
- required frontend components/blocks
- required backend/service changes
- possible migrations
- resource integration plan
- risks
- recommended implementation order
```
