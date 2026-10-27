# CP-09 combined per-setting proof table, the three gates and the usability tasks (turn 34, 27 Oct 2026; updated turns 35–38: install columns, G21–G23, SR-CHANNEL-KIND-01, the A16 CP-09 acceptance results)

Coordinator note, turn 34 (chunk D, CP-09):
1. one combined per-setting table;
2. the three gates (brief §3 CP-09), with the exact proof each missing row still needs and where it closes;
3. the usability tasks and the 130%/200% text-scale checks for the CP-09 phone turns.

**Server-progress, not a source.** Android's CP-06/07 round binds to `2a31e55e`. No product change, no production SQL, deploy or environment change.

## 0. Sources, key and rules

**Rows:** 142 settings, all taken from the existing per-setting tables. **Nothing was redone; the cells are android's and the iMac's**, re-coded to one key and joined with the server's proofs.

| Family | Table | Rows | Columns used |
|---|---|---|---|
| CP-04 | `stage2/android/cp04-setting-proof-table.md` at `ios/verse-b6-s2` `c8c12f9e` | 40 | android's cells plus the iMac's independent iOS column (android's `02a61e7b` copy adds only a CP-09 delta note under the rows) |
| CP-05 | `cp05-setting-proof-table.md` at android `02a61e7b` (#966) | 53 | android's cells with its CP-09 A16 delta, plus the iMac's iOS column, carried |
| CP-06/07 | `cp0607-setting-proof-table.md` at android `02a61e7b` (#966) | 49 | android's cells with the **A16 column after its CP-09 pass** and the iMac's **iPhone column** (#962), carried exactly |

**Server proofs:** at `2a31e55e` (inventory `cp09-population-inventory.md` §2, §3, §6), plus `readerWorkMutationPgProof` **13/13**, run this turn for the Reader feature row.

**Evidence key (strongest per link):**

| Code | Meaning |
|---|---|
| **S** | source |
| **F** | client fixture or browser |
| **I** | in-memory (server handler or service, or real-serializer fixture) |
| **D** | disposable database (`postgres:17` or embedded) |
| **P** | installed on a phone |
| **P½** | installed for some paths only (the table names the pending part) |
| **N/A** | no such link (a read has no persistence; a client-only row has no server write) |

**Re-coding rules:**
- In the server columns (authorization, persistence), android's **F** (an in-memory GOV or route fixture) is re-coded **I**. A read-only persistence cell is **N/A**.
- **Cross-cutting upgrades on every row:**
  - **I\*** declaration: the compiled manifest's sections and controls equal the real compiler (`cp04`/`cp07` fixtures; DeclarationDeltaCheck 14/14; CP-04 declarations 17/17). For existing Verses, item 14 is **D** (K1–K7).
  - **I†** tier: one authority for panel and server (parity 7/7, 61,440 assertions over 1,280 actors; matrix 6/6, 3,024 comparisons).
- **Server upgrades** take a row's cell to the proof named in its last column:
  - PW G1–G8, R7/R8, I2, X0–X11, V1–V3;
  - RI G10/G12/G16, P3, P7, P12;
  - DU U9; AdminConfig R1–R2; WK W1–W5;
  - readerWorkMutation.
- **Server gaps** keep their I with their gap ID (G11–G23).

**The gates (per row):**
- **FT, functional truth:**
  - **met** when authorization and persistence are D or N/A, and the client chain (destination, request, fresh read, receipt, Back) is each ≥ F, or the setting was observed installed (P) on a phone;
  - **part** when the server links pass but the client chain is only partly observed.
- **UP, usable presentation:**
  - **met** when destination, receipt and Back are rendered (≥ F: browser captures with the shared page system) or observed installed;
  - **part** when only some are.
  - Every family still needs its presentation review (§2.2).
- **DB, device behaviour:** **both** = P on the A16 and the iPhone; **½** = at least one phone has P or P½; **—** = none yet.

**Live:** the release step the row's truth depends on, for existing Verses or production: migrations #2/#4/#5, item 14, E1/E2.

## 1. The combined table

Population (inventory §1): the server's answer depends on recipe × tier/custom role × capability only. Layout and platform enter only on the phones, so every P cell is per platform and every page is rendered per layout scheme by android's browser fixtures (three schemes; nine layouts' roots unchanged except the return hooks).

| # | Family | Setting / register IDs | Decl | Tier | Dest | Req | Auth | Persist | Fresh | Rcpt | Back | A16 | iPhone | FT | UP | DB | Live | Server proof / gap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | CP-04 | Roster, search, refresh — LG-ALL-members-01; UX-ALL-members-01 | I* | F | F | F | D | N/A | F | F | F | P½ | P | met | met | ½ |  | G1 |
| 2 | CP-04 | Member context — LG-ALL-members-02; UX-ALL-members-02; UX-S-members-01 | I* | F | F | F | D | N/A | F | F | F | P | P | met | met | both |  | G2 |
| 3 | CP-04 | Role list — LG-ALL-members-03; UX-ALL-members-05 | I* | F | F | F | D | N/A | D | F | F | P | P | met | met | both |  | G3 |
| 4 | CP-04 | Create role — LG-ALL-members-03 | I* | F | F | F | D | D | F | F | F | — | P | met | met | ½ | migration #2 | R7/R8 |
| 5 | CP-04 | Rename role — LG-ALL-members-04 | I* | F | F | F | D | D | F | F | F | P | P | met | met | both |  | R7/R8 |
| 6 | CP-04 | Grouped permissions — LG-ALL-members-03/07; UX-ALL-members-05 | I* | F | F | F | D | D | F | F | F | P½ | P | met | met | ½ |  | R7/R8 |
| 7 | CP-04 | Save role / refusal — CP04-ROLES-COPY-01; LG-ALL-members-03 | I* | F | F | F | D | D | F | F | F | P½ | P½ | met | met | ½ | migration #2 | R7/R8 |
| 8 | CP-04 | Role revision / concurrent save — SR-ROLES-CAS-01; LG-ALL-members-03/04/05 | I* | F | F | F | D | D | F | F | F | P | P½ | met | met | ½ | migration #2 |  |
| 9 | CP-04 | Remove role — LG-ALL-members-05 | I* | F | F | F | D | D | D | F | F | P | P | met | met | both | migration #2 |  |
| 10 | CP-04 | Assign built-in/custom role — LG-ALL-members-07 | I* | F | F | F | D | D | F | F | F | P½ | — | met | met | ½ |  | G4; G4 |
| 11 | CP-04 | Timeout duration/note — LG-ALL-members-06; UX-ALL-members-03 | I* | F | F | S | D | D | D | S | F | P½ | P½ | part | part | ½ |  |  |
| 12 | CP-04 | End timeout — LG-ALL-members-06 | I* | F | S | S | D | D | D | S | S | P | P | met | met | both |  |  |
| 13 | CP-04 | Remove member — LG-ALL-members-06 | I* | F | S | S | D | D | D | S | S | — | P | met | met | ½ |  |  |
| 14 | CP-04 | Ban — LG-ALL-members-06 | I* | F | S | S | D | D | D | S | S | — | P | met | met | ½ |  |  |
| 15 | CP-04 | Unban — LG-ALL-members-06 | I* | F | S | S | D | D | D | S | S | — | P | met | met | ½ |  |  |
| 16 | CP-04 | Owner note — LG-ALL-members-08; UX-ALL-members-04 | I* | F | F | F | D | D | D | F | F | P | P | met | met | both |  |  |
| 17 | CP-04 | Member history / older page — LG-ALL-members-09; UX-ALL-members-04 | I* | F | F | F | D | N/A | F | F | F | P½ | P½ | met | met | ½ |  |  |
| 18 | CP-04 | Report member — LG-ALL-members-10; UX-ALL-members-06 | F | F | F | S | D | D | D | F | F | — | P½ | part | met | ½ |  |  |
| 19 | CP-04 | Report Verse/archive/wall — LG-ALL-mod-01; LG-R-mod-06; LG-S-mod-07 | F | F | F | S | D | D | S | F | S | — | — | part | part | — |  | V1–V3; V1–V3 |
| 20 | CP-04 | Create invitation — LG-ALL-members-11; LG-C-recipe-04 | F | F | I | F | D | D | D | F | F | P½ | P½ | met | met | ½ | item 14 (Reader invite, existing Verses) |  |
| 21 | CP-04 | List invite links — LG-ALL-members-11 | F | F | I | F | D | N/A | D | F | F | P½ | P½ | met | met | ½ |  | I2 |
| 22 | CP-04 | Revoke invite — LG-ALL-members-11 | I* | F | I | S | D | D | D | F | S | P½ | P½ | part | part | ½ |  |  |
| 23 | CP-04 | Request Hub channel access — LG-C-members-13; UX-C-members-01 | F | I† | I | S | D | D | F | F | S | — | — | part | part | — |  | X0–X2; X1 |
| 24 | CP-04 | Access request/grant list — LG-C-members-12; CP04-GRANTS-UNAVAILABLE-01 | F | F | F | F | D | N/A | F | F | S | P | P | met | met | both |  | X1/X6 |
| 25 | CP-04 | Approve access — LG-C-members-12 | I* | F | S | S | D | D | F | F | S | — | — | part | part | — |  | X4–X6; X4 |
| 26 | CP-04 | Decline access — LG-C-members-12 | I* | F | S | S | D | D | F | F | S | — | — | part | part | — |  | X10–X11; X10 |
| 27 | CP-04 | Withdraw channel grant — LG-C-members-12 | I* | F | S | F | D | D | F | F | S | — | P½ | part | part | ½ |  | X8–X9; X8 |
| 28 | CP-04 | Reports status filter/list/older — LG-C-mod-02; LG-R-mod-06; LG-S-mod-07 | F | F | F | F | D | N/A | F | F | F | P½ | P½ | met | met | ½ |  |  |
| 29 | CP-04 | Report target/reason/detail — LG-C-mod-02; UX-C-moderation-01/02 | I* | F | F | F | D | N/A | F | F | F | P | P | met | met | both |  | G5 |
| 30 | CP-04 | Mark reviewing — LG-C-mod-03 | I* | F | S | S | D | D | F | F | S | — | P | met | met | ½ |  | G6; G6 |
| 31 | CP-04 | Escalate report — LG-C-mod-03 | I* | F | S | S | D | D | S | F | S | — | P | met | met | ½ |  | G7; G7 |
| 32 | CP-04 | Resolve report — LG-C-mod-03 | I* | F | F | F | D | D | D | F | F | P½ | P | met | met | ½ | migration #4 |  |
| 33 | CP-04 | Dismiss report — LG-C-mod-03 | I* | F | S | F | D | D | F | F | S | — | P | met | met | ½ | migration #4 |  |
| 34 | CP-04 | Optional report decision note — LG-C-mod-03; UX-C-moderation-03 | I* | I† | F | F | D | D | D | F | S | — | P½ | part | part | ½ | migration #4 |  |
| 35 | CP-04 | Remove resource — LG-C-mod-05; UX-C-moderation-04 | I* | F | F | F | D | D | D | F | F | P | P | met | met | both |  |  |
| 36 | CP-04 | Restore resource — LG-C-mod-05 | I* | F | S | F | D | D | D | F | S | P | P | met | met | both |  |  |
| 37 | CP-04 | Restricted channels — LG-C-mod-04 | I* | F | S | S | D | N/A | S | S | S | — | — | — | — | — |  | G8 |
| 38 | CP-04 | Check saved role/member change — UX-ALL-RCPT-01; LG-ALL-members-03/06 | I* | I† | F | F | N/A | N/A | F | F | F | — | P½ | met | met | ½ |  | client receipt over rows 4–15; client journal |
| 39 | CP-04 | Check/retry same report decision — UX-ALL-RCPT-01; LG-C-mod-03/05 | I* | F | F | F | D | D | F | F | S | — | P½ | part | part | ½ | migration #4 |  |
| 40 | CP-04 | Dirty Back / Keep / Discard — C5; UX-ALL-RCPT-01 | I* | I† | F | F | N/A | N/A | S | F | F | P | P | met | met | both |  | client; client journal |
| 41 | CP-05 | Member shared shelf — LG-ALL-AUD-05 / UX-ALL-AUD-03 | I* | I† | S | S | D | N/A | S | S | S | — | P | met | met | ½ |  |  |
| 42 | CP-05 | List and search — LG-ALL-res-01 / UX-ALL-resources-01 | I* | F | F | F | D | N/A | F | F | F | P½ | P | met | met | ½ |  | P3; paging/search I G11 |
| 43 | CP-05 | Type / visibility filters — LG-ALL-res-01 | I* | I† | F | F | D | N/A | F | S | S | — | — | part | part | — |  | P3; filters I G11 |
| 44 | CP-05 | Archived view — LG-ALL-res-06 | I* | I† | F | F | D | N/A | F | F | F | P½ | P½ | met | met | ½ |  |  |
| 45 | CP-05 | Resource detail — LG-ALL-res-02 / UX-ALL-resources-02 | I* | F | F | F | D | N/A | F | F | F | P | P½ | met | met | ½ |  |  |
| 46 | CP-05 | Open link — LG-ALL-res-02 | I* | I† | S | S | D | N/A | S | S | S | — | — | — | — | — |  |  |
| 47 | CP-05 | Open stored file — LG-ALL-res-02 | I* | I† | S | S | D | N/A | S | S | S | — | — | — | — | — |  | G12 |
| 48 | CP-05 | Add link — LG-ALL-res-03 | I* | F | F | F | D | D | F | F | F | — | — | met | met | — |  |  |
| 49 | CP-05 | Add text — LG-ALL-res-03 | I* | F | F | F | D | D | F | F | F | P | P | met | met | both |  |  |
| 50 | CP-05 | Upload file/image/PDF — LG-ALL-res-04 / UX-ALL-resources-03 | I* | F | F | F | D | D | F | F | S | P½ | P½ | part | part | ½ |  |  |
| 51 | CP-05 | Pending uploads — LG-ALL-res-04 | I* | I† | F | F | D | D | F | F | S | P½ | P½ | part | part | ½ |  | G10; P12 |
| 52 | CP-05 | Edit title/description — LG-ALL-res-05 | I* | F | F | F | D | D | F | F | F | P½ | P | met | met | ½ |  |  |
| 53 | CP-05 | Change visibility — LG-ALL-res-05 | I* | I† | F | S | D | D | F | F | S | — | P½ | part | part | ½ |  |  |
| 54 | CP-05 | Managed images — LG-ALL-res-13 / UX-ALL-resources-07 | I* | I† | S | S | D | D | S | F | S | — | P | met | met | ½ |  |  |
| 55 | CP-05 | Attach / detach — LG-ALL-res-08 | I* | I† | F | F | D | D | F | F | F | P½ | P | met | met | ½ |  |  |
| 56 | CP-05 | Archive resource — LG-ALL-res-06 / UX-ALL-resources-04 | I* | I† | S | S | D | D | F | S | S | P | P | met | met | both |  |  |
| 57 | CP-05 | Restore resource — LG-ALL-res-06 | I* | F | F | F | D | D | F | F | F | P½ | P | met | met | ½ |  |  |
| 58 | CP-05 | Remove resource — LG-ALL-res-07 | I* | I† | S | S | D | D | S | F | S | P | P | met | met | both |  |  |
| 59 | CP-05 | Report resource — LG-ALL-res-09 | I* | I† | S | S | D | D | S | S | S | — | — | — | — | — |  |  |
| 60 | CP-05 | Starter pack list/preview — LG-ALL-res-10 / UX-ALL-resources-05 / CP05-PACKS-COPY-01 | I* | I† | F | F | I | N/A | F | F | F | — | P | — | met | ½ |  | G13 |
| 61 | CP-05 | Import pack, modes — LG-ALL-res-10 | I* | I† | F | F | I | I | F | F | F | — | P½ | — | met | ½ |  | G13; G13 |
| 62 | CP-05 | Reader Add a reference — LG-R-res-11 | I* | I† | S | S | D | D | S | S | S | P½ | — | part | part | ½ |  |  |
| 63 | CP-05 | Showcase Add a material — LG-S-res-12 | F | I† | F | F | D | D | F | F | S | — | — | part | part | — |  |  |
| 64 | CP-05 | Hero / background image — LG-ALL-design-01 / UX-ALL-design-01 | I* | I† | F | F | D | D | F | F | F | — | P½ | met | met | ½ |  |  |
| 65 | CP-05 | Search image — LG-ALL-design-02 | I* | I† | F | S | D | D | F | S | S | — | P½ | part | part | ½ |  |  |
| 66 | CP-05 | Position existing image — LG-ALL-design-03 / L13 | I* | F | F | F | D | D | F | F | F | — | P | met | met | ½ |  | DU U9; DU U9 |
| 67 | CP-05 | Design Studio — LG-ALL-design-04 | I* | I† | S | S | D | D | S | S | S | P½ | — | part | part | ½ |  |  |
| 68 | CP-05 | Legacy customize/reset — LG-ALL-design-05/06 | I* | I† | S | S | D | D | S | S | S | — | — | — | — | — |  |  |
| 69 | CP-05 | Add-ons list/placement — LG-ALL-SVC-01 / UX-ALL-SVC-01 | I* | I† | F | F | I | N/A | F | F | S | — | P | — | met | ½ |  | G14 |
| 70 | CP-05 | Add-on attach/pause/resume/detach — LG-ALL-SVC-01 | I* | I† | F | F | D | D | F | F | S | — | P | met | met | ½ |  |  |
| 71 | CP-05 | Dirty Back and Exit — LG-ALL-LIFE-02 | I* | I† | F | S | N/A | N/A | F | F | S | P½ | P | met | met | ½ |  | client; client journal |
| 72 | CP-05 | Archive Verse — LG-ALL-LIFE-01 / UX-ALL-LIFE-02 | I* | F | F | F | D | D | F | F | F | — | P | met | met | ½ |  |  |
| 73 | CP-05 | Restore Verse — LG-ALL-LIFE-01 | I* | I† | F | F | D | D | F | F | F | — | P | met | met | ½ |  |  |
| 74 | CP-05 | Leave Verse — LG-ALL-AUD-04 / UX-ALL-LIFE-01 | I* | F | F | F | D | D | S | F | S | — | P | met | met | ½ |  |  |
| 75 | CP-05 | Exit and dirty guard — LG-ALL-LIFE-02 | I* | I† | F | S | N/A | N/A | F | F | F | P½ | P | met | met | ½ |  | client; client journal |
| 76 | CP-05 | Reader favourites — C6-S2-RFAV / S2-R-FAV | I* | I† | S | S | D | D | S | S | S | P½ | — | part | part | ½ |  |  |
| 77 | CP-05 | Reader notes refusal — C6-S2-RNOTES / S2-R-NOTES | I* | I† | S | F | I | I | F | F | S | — | — | — | part | — |  | G15; G15 |
| 78 | CP-05 | Keyed text/link/upload — CP05-RECOVERY-CLIENT-01 / LG-ALL-res-03/04 | I* | I† | F | F | D | D | F | F | F | P½ | P½ | met | met | ½ | migration #5 |  |
| 79 | CP-05 | Retry same addition — CP05-RECOVERY-CLIENT-01 / LG-ALL-res-03/04 | I* | I† | F | F | D | D | F | F | F | P½ | P | met | met | ½ | migration #5 |  |
| 80 | CP-05 | Retain upload text — CP05-RECOVERY-CLIENT-01 / UX-ALL-resources-03 | I* | I† | F | F | N/A | N/A | F | F | F | — | P | met | met | ½ |  | client; client journal |
| 81 | CP-05 | Old unkeyed pending addition — CP05-RECOVERY-CLIENT-01 | I* | I† | S | F | N/A | N/A | S | F | S | — | — | part | part | — |  | client; client journal |
| 82 | CP-05 | Lost remove/archive/Restore — CP05-RECOVERY-CLIENT-01 / LG-ALL-res-06/07 | I* | I† | F | F | D | D | F | F | F | — | — | met | met | — |  |  |
| 83 | CP-05 | Lost visual upload — CP05-RECOVERY-CLIENT-01 / LG-ALL-design-01/02 | I* | I† | F | F | D | D | F | F | F | — | — | met | met | — |  |  |
| 84 | CP-05 | Lost Verse Restore — CP05-RECOVERY-CLIENT-01 / LG-ALL-LIFE-01 | I* | I† | F | F | D | D | F | F | S | — | P | met | met | ½ |  |  |
| 85 | CP-05 | Lost Leave — CP05-RECOVERY-CLIENT-01 / LG-ALL-AUD-04 | I* | I† | F | F | D | D | S | S | S | — | P | met | met | ½ |  |  |
| 86 | CP-05 | Role refusal visibility — CP04-IOS-01 / UX-ALL-RCPT-01 / UX-ALL-members-05 / LG-ALL-members-0… | I* | I† | F | F | D | D | F | S | F | P½ | P | met | met | ½ |  |  |
| 87 | CP-05 | Finalized report note — CP04-IOS-02 / LG-C-mod-03/05 / UX-C-moderation-03/04 | I* | I† | F | F | D | D | F | F | F | P½ | P | met | met | ½ | migration #4 | G16; G16 |
| 88 | CP-05 | First stored/held 503 — CP05-RESOPS-CLIENT-01 / LG-ALL-res-04 | I* | I† | F | F | D | D | F | F | F | P½ | P½ | met | met | ½ | migration #5 |  |
| 89 | CP-05 | Admission state — CP05-RESOPS-CLIENT-02 / LG-ALL-res-04 | I* | I† | F | F | D | D | F | F | F | P½ | P | met | met | ½ | migration #5 |  |
| 90 | CP-05 | Stored upload, File no longer held — CP05-RESOPS-CLIENT-02 / UX-ALL-resources-03 | I* | I† | F | F | D | N/A | F | S | S | — | P | met | met | ½ |  | client checkpoint; server P12 D |
| 91 | CP-05 | Partial / unknown placement — CP05-RESOPS-CLIENT-03 / UX-ALL-RCPT-01 / LG-ALL-res-08 | I* | I† | F | F | D | D | F | F | F | P½ | P | met | met | ½ | migration #5 |  |
| 92 | CP-05 | Refused settlement 403 — CP05-RESOPS-CLIENT-04 / CP05-RECOVERY-CLIENT-01 | I* | I† | F | F | D | N/A | F | F | F | P | P | met | met | both | migration #5 | client journal; server P12 D |
| 93 | CP-05 | 404 / unknown settlement — CP05-RECOVERY-CLIENT-01 / UX-ALL-RCPT-01 | I* | I† | F | F | D | N/A | F | F | F | — | P½ | met | met | ½ | migration #5 | client journal |
| 94 | CP-06/07 | Overview counts — LG-ALL-HOME-01, UX-ALL-HOME-01 | F | F | F | F | I | N/A | F | F | F | P½ | P | — | met | ½ |  | G19 |
| 95 | CP-06/07 | Reports needing you — LG-ALL-HOME-02 | F | F | S | F | I | N/A | F | F | S | — | P | — | met | ½ | item 14 (Showcase moderation declared) | G19 |
| 96 | CP-06/07 | Channel requests waiting — LG-ALL-HOME-02, LG-C-HOME-03 | F | F | N/A | S | D | N/A | S | F | S | — | P | met | met | ½ | live data |  |
| 97 | CP-06/07 | Setup steps left / Continue setup — CP06-SETUP-COUNT-01, LG-ALL-SETUP-02 | F | F | F | S | I | N/A | F | F | F | P | P | — | met | both |  | G18 |
| 98 | CP-06/07 | Quick create — LG-ALL-HOME-02 | I* | I† | F | S | N/A | N/A | S | S | F | — | — | part | part | — |  | each command's own gate |
| 99 | CP-06/07 | Comments require membership — LG-ALL-HOME-03, UX-ALL-HOME-03, LG-ALL-recipe-05 | F | F | F | F | I | D | F | F | F | P | P | — | met | both |  | G21 deferred; B5 D8 table |
| 100 | CP-06/07 | Insights current values — LG-ALL-INS-01, LG-R/C-ANA-01, UX-ALL-INS-01 | F | F | F | F | I | N/A | F | F | F | P½ | P | — | met | ½ |  | G19 |
| 101 | CP-06/07 | Insights window, refresh, history — LG-ALL-INS-01, LG-ALL-ANA-01 | I* | I† | F | S | I | N/A | S | S | S | — | P½ | — | part | ½ |  | G19 |
| 102 | CP-06/07 | Insights channel breakdown — LG-C-ANA-01 | I* | I† | S | S | I | N/A | S | N/A | S | — | — | — | — | — |  | G19 |
| 103 | CP-06/07 | Channel activity — LG-C-recipe-03 | I* | I† | S | S | I | N/A | S | S | S | — | — | — | — | — |  | G19 |
| 104 | CP-06/07 | Health summary / refresh — LG-ALL-DIAG-01/02, UX-ALL-DIAG-01 | I* | I† | F | F | I | N/A | F | F | F | P | P | — | met | both | E1, E2 | HEALTH; O E2 |
| 105 | CP-06/07 | Health technical detail / history — same IDs | I* | I† | F | S | I | N/A | F | S | F | P | P½ | — | met | ½ | E1, E2 | HEALTH; O E2 |
| 106 | CP-06/07 | Authored Activity — CP06-LOG-TITLE-01, LG-ALL-LOG-01, UX-ALL-LOGS-01 | I* | I† | F | F | I | D | F | F | F | P | P | — | met | both |  | G20; AdminConfig D1 |
| 107 | CP-06/07 | Technical Activity — LG-ALL-LOG-02, UX-ALL-LOGS-02 | I* | I† | F | F | I | N/A | F | F | F | P | P | — | met | both |  | G20 |
| 108 | CP-06/07 | Setup labels, counts, refresh — CP06-SETUP-LABELS-01, LG-ALL-SETUP-01/01m/03, UX-ALL-SET-01/02 | F | F | F | S | I | N/A | F | F | F | P | P½ | — | met | ½ |  | G18 |
| 109 | CP-06/07 | About / View Verse info — CP06-INFO-ROUTE-01, LG-ALL-TERM-04, LG-ALL-AUD-07 | F | F | F | S | I | N/A | F | F | S | P | P½ | — | met | ½ |  | G22 deferred |
| 110 | CP-06/07 | Your Verse profile / access — LG-ALL-AUD-02, UX-ALL-AUD-02 | F | F | F | S | I | N/A | F | S | S | P½ | P½ | — | part | ½ |  | G22 deferred |
| 111 | CP-06/07 | Reader publish — LG-R-recipe-01 | I* | I† | S | S | I | D | S | S | F | — | — | — | part | — |  | G17; WK W1–W5 |
| 112 | CP-06/07 | Archive display name — LG-R-recipe-02 | I* | I† | S | F | D | D | S | F | S | — | P | met | met | ½ |  | AdminConfig R1–R2; R1 |
| 113 | CP-06/07 | Archive description — same | I* | I† | S | F | D | D | S | F | S | — | P½ | part | part | ½ |  | AdminConfig R1–R2; R1 |
| 114 | CP-06/07 | Archive notes — LG-R-recipe-02, S2-R-NOTES | I* | I† | S | F | I | I | F | F | S | — | P | — | met | ½ |  | G15; G15 |
| 115 | CP-06/07 | Curator name / bio / image — LG-R-recipe-03 | I* | I† | S | S | D | D | S | F | S | — | P½ | part | part | ½ |  |  |
| 116 | CP-06/07 | Curator favourite works — LG-R-recipe-03, S2-R-FAV | I* | I† | S | S | D | D | F | F | S | — | P | met | met | ½ |  |  |
| 117 | CP-06/07 | Reader feature work — LG-R-recipe-04 | I* | I† | S | S | D | D | S | S | S | — | — | — | — | — |  | readerWorkMutation 13/13; readerWorkMutation |
| 118 | CP-06/07 | Reader report / moderation — LG-R-mod-06 | I* | I† | S | S | D | D | S | S | S | — | P½ | part | part | ½ |  | CP-04 V1–V3, D rows |
| 119 | CP-06/07 | Hub room name — LG-C-recipe-01, UX-C-recipe-01 | I* | I† | F | S | D | D | S | S | F | — | P | met | met | ½ |  |  |
| 120 | CP-06/07 | Hub room topic — same | I* | I† | S | S | D | D | S | S | S | — | P½ | part | part | ½ |  |  |
| 121 | CP-06/07 | Hub private room on create — same | I* | I† | S | S | D | D | S | S | S | — | — | — | — | — |  | C1 route; G23 |
| 122 | CP-06/07 | Hub archive room — same | I* | I† | S | S | D | D | S | S | S | — | — | — | — | — |  |  |
| 123 | CP-06/07 | Hub channel name — LG-C-recipe-01 | I* | I† | F | F | D | D | F | F | F | P½ | P | met | met | ½ |  |  |
| 124 | CP-06/07 | Hub channel slug — same | I* | I† | S | S | D | D | S | S | S | — | — | — | — | — |  | C3 route; G23 |
| 125 | CP-06/07 | Hub channel topic — same | I* | I† | S | S | D | D | S | S | S | — | P½ | part | part | ½ |  |  |
| 126 | CP-06/07 | Hub channel kind — same | I* | I† | S | S | D | D | S | S | S | — | — | — | — | — |  | C3 route; G23 |
| 127 | CP-06/07 | Hub channel read policy — same | I* | I† | S | S | D | D | S | S | S | — | P½ | part | part | ½ |  |  |
| 128 | CP-06/07 | Hub channel write policy — same | I* | I† | S | S | D | D | S | S | S | — | P½ | part | part | ½ |  |  |
| 129 | CP-06/07 | Hub channel posting mode — same | I* | I† | S | S | D | D | S | S | S | — | P½ | part | part | ½ |  | C4 route; G23 |
| 130 | CP-06/07 | Hub archive channel — same | I* | I† | S | S | D | D | S | S | S | — | P½ | part | part | ½ |  |  |
| 131 | CP-06/07 | Hub landing keyboard — CP07-AUTOFOCUS-01, LG-C-recipe-05 | I* | I† | F | N/A | N/A | N/A | F | F | F | P | P | met | met | both |  |  |
| 132 | CP-06/07 | Hub access requests / grants — LG-C-recipe-02 | I* | I† | S | S | D | D | S | S | S | — | P | met | met | ½ |  |  |
| 133 | CP-06/07 | Showcase new work — LG-S-recipe-01 | I* | I† | S | S | I | D | S | S | F | — | P | — | met | ½ |  | G17; WK W4 |
| 134 | CP-06/07 | Showcase statement — CP07-SHOWCASE-LINKS-01, LG-S-recipe-02 | I* | I† | F | S | D | D | S | S | F | P½ | P | met | met | ½ | item 14 (existing Verses) |  |
| 135 | CP-06/07 | Showcase work title / statement / details — LG-S-recipe-02 | I* | I† | S | S | D | D | S | S | S | — | P | met | met | ½ | item 14 (existing Verses) |  |
| 136 | CP-06/07 | Showcase series label — LG-S-recipe-02 | I* | I† | S | S | D | D | S | S | S | — | P½ | part | part | ½ | item 14 (existing Verses) |  |
| 137 | CP-06/07 | Showcase featured work — LG-S-recipe-02 | I* | I† | S | S | D | D | S | S | S | — | P | met | met | ½ | item 14 (existing Verses) |  |
| 138 | CP-06/07 | Showcase materials / add material — LG-S-res-12, LG-S-recipe-02 | I* | I† | F | S | D | D | S | S | S | P | P | met | met | both | item 14 (existing Verses) | RI P7 |
| 139 | CP-06/07 | Showcase share wall — LG-S-recipe-02 | I* | I† | S | S | N/A | N/A | S | S | S | — | — | — | — | — | item 14 (existing Verses) | client share; no write |
| 140 | CP-06/07 | Showcase report / moderation — LG-S-mod-07 | I* | I† | S | S | D | D | S | S | S | — | — | — | — | — |  | CP-04 V1–V3, D rows |
| 141 | CP-06/07 | Recipe panel Back names — CP07-PANEL-BACK-LABEL-01 | I* | I† | S | N/A | N/A | N/A | S | S | F | — | P | met | met | ½ |  |  |
| 142 | CP-06/07 | Pending human upload — CP05-RESOPS-CLIENT-05 | I* | I† | F | F | D | N/A | F | F | S | — | — | part | part | — |  | RI P12 |

## 2. The three gates

### 2.1 Functional truth (FT)

| Family | met | part | open |
|---|---|---|---|
| CP-04 | 29 | 10 | 1 |
| CP-05 | 35 | 10 | 8 |
| CP-06/07 | 12 | 12 | 25 |
| **all** | **76** | **32** | **34** |

**Met (rows):** 1–10, 12–17, 20–21, 24, 28–33, 35–36, 38, 40–42, 44–45, 48–49, 52, 54–58, 64, 66, 70–75, 78–80, 82–93, 96, 112, 116, 119, 123, 131–132, 134–135, 137–138, 141.

**What each missing row still needs, by where it closes:**

1. **The CP-09 phone turns for CP-06/07** (the paths the A16 left "P unobserved" and the iMac marked "not exercised" in #962) close the client half of rows **98, 101–103, 110–111, 113, 115, 117–118, 120–122, 124–130, 136, 139–140, 142**. These are android's P-pending rows: the information pages, recipe editors reached from the panel, Hub focused task pages and Showcase wall operations. Each needs **P** for the chain destination → request → receipt → Back, with a fresh read after the save. Their server half is already D, except the rows listed in 3 and 4.
2. **The CP-09 phone turns** (fixture paths on both phones) close the client half of CP-04/05 rows **11, 18–19, 22–23, 25–27, 34, 37, 39, 43, 46–47, 50–51, 53, 59, 62–63, 65, 67–68, 76–77, 81**. Those rows have only source or fixture client links and no installed observation yet. Partly observed rows **11, 18–19, 22–23, 25–27, 34, 39, 43, 50–51, 53, 62–63, 65, 67, 76, 81** need their pending paths named in android's and the iMac's cells: CP04-IOS-PROOF-01, CP05-IOS-PROOF-01 (full host and edge, Add-material entry, all add-on sections and tiers, native picker), and the A16 "P unobserved" cells.
3. **CP09-SRV-GAPS-02 (turn 35) and SR-CHANNEL-KIND-01 (turn 36):**
   - **SR-CHANNEL-KIND-01 (fixed, D):** creating a channel checks `kind` and the three policies against their vocabularies before any write; an unknown value is 400 `CHANNEL_FIELD_INVALID` naming the field. The server vocabulary equals the declared form's options (PW checks for drift). PW **104/104**; on the pre-fix code it fails.
   - **G23 closed (D):** PW **G23** ×4, through the real handlers with the compiled declaration's own bodies: a private room reads back `is_private` with the owner's seat; slug, kind, topic and the three policies read back as sent; slug and kind are create-only (the declared edit form never sends them); an unknown posting mode is a 400 with no write. PW **102/102**; with `is_private` ignored in a scratch backend, G23 fails (101/102).
   - **G21 (comments route) and G22 (About/profile projection): deferred-with-disposition.** The routes run on Main's card loader and the enter projection (outreach guard, containment gate, publications, friends, profile visibility, and `or()` seat filters outside `pgRestSubset`). The table half of G21 is D (B5 D8), the route I (B5 tests). G22 is a pure projection over the stored payload, I (C6-S2-ABOUT, TERM-04). Both are reads, and the A16 has observed both (P, the round's Installed column).
4. **Deferred-with-disposition** (I proofs named in the inventory §6): rows **60–61, 69, 77, 94–95, 97, 99–103, 106–111, 114, 133**.
   - G11 paging and search: the harness has no `or()`.
   - G13 packs; G14 add-on offer filter; G15 Reader notes refusal.
   - G17 work-create route layer; G18 the `setup_summary` read; G19 metric reads; G20 the audit read; G21, G22 (above).
   - Health (rows 104–105) is **O**, not D: after E1 at release, E2 (a live Health read shows `monitoring.state:"current"`).
5. **Release (live dependency):** these rows are true in source and on a database, and become true for production at the release step named.

   | Release step | Rows |
   |---|---|
   | E1, E2 | 104–105 |
   | item 14 (Reader invite, existing Verses) | 20 |
   | item 14 (Showcase moderation declared) | 95 |
   | item 14 (existing Verses) | 134–139 |
   | live data | 96 |
   | migration #2 | 4, 7–9 |
   | migration #4 | 32–34, 39, 87 |
   | migration #5 | 78–79, 88–89, 91–93 |

   Their release check is the deploy-verified list and the phone smoke (proposal §7, §8), not a re-review.

### 2.2 Usable presentation (UP)

| Family | met | part | open |
|---|---|---|---|
| CP-04 | 30 | 9 | 1 |
| CP-05 | 38 | 11 | 4 |
| CP-06/07 | 25 | 15 | 9 |
| **all** | **93** | **35** | **14** |

**Met (rows):** 1–10, 12–18, 20–21, 24, 28–33, 35–36, 38, 40–42, 44–45, 48–49, 52, 54–58, 60–61, 64, 66, 69–75, 78–80, 82–97, 99–100, 104–109, 112, 114, 116, 119, 123, 131–135, 137–138, 141.

**Missing or partial** (rows 11, 19, 22–23, 25–27, 34, 37, 39, 43, 46–47, 50–51, 53, 59, 62–63, 65, 67–68, 76–77, 81, 98, 101–103, 110–111, 113, 115, 117–118, 120–122, 124–130, 136, 139–140, 142): they need a rendered capture of the destination, the receipt and the Back state, or an installed observation.
- CP-06/07 rows close in the round's browser captures (android B06) and its A16 pass.
- CP-04/05 rows close in the CP-09 phone turns.

**For every family:** UP is a review gate, not a code. It still needs the family presentation review (brief §3 design gate pattern, P3: one review per family, corrections batched), taken against the usability tasks in §3:
- the coordinator's critique of the captures;
- the iMac's touch and keyboard check;
- the owner's comprehension.

The design gate passed on `cc688ebc` for the shell and the page system. CP-04 and CP-05 have their installed rounds but no recorded family review in my inputs. CP-06/07 has neither yet.

### 2.3 Device behaviour (DB)

| Family | both phones | one phone or partial | none |
|---|---|---|---|
| CP-04 | 11 | 24 | 5 |
| CP-05 | 4 | 38 | 11 |
| CP-06/07 | 7 | 30 | 12 |
| **all** | **22** | **92** | **28** |

**Met on both phones (rows):** 2–3, 5, 9, 12, 16, 24, 29, 35–36, 40, 49, 56, 58, 92, 97, 99, 104, 106–107, 131, 138.

- **The A16 still needs P** for rows 1, 4, 6–7, 10–11, 13–15, 17–23, 25–28, 30–34, 37–39, 41–44, 46–48, 50–55, 57, 59–91, 93–96, 98, 100–103, 110–130, 132–137, 139–142.
- **The iPhone still needs P** for rows 7–8, 10–11, 17–23, 25–28, 34, 37–39, 43–48, 50–51, 53, 59, 61–65, 67–68, 76–78, 81–83, 88, 93, 98, 101–103, 105, 108–111, 113, 115, 117–118, 120–122, 124–130, 136, 139–140, 142.
- **CP-06/07** (rows 94–142): the A16 cells come from android's round `ac94b2eb`, the iPhone cells from the iMac's #962. What remains closes in the CP-09 phone turns: the A16 full-host harness (CP0607-A16-HARNESS-01), the editor writes the iMac marks "not exercised", and OS text size at normal-range sizes (owner, 27 Oct).
- **Rows with a release step in §2.1 (5)** need the post-install smoke (proposal §8) on production data, after deploy-verified.
- **Not P2 here:** text scale at 130% and 200% (§3.4); the Reader report sheet against the keyboard; moderator pages on a real Verse (P2: fixtures only, unless the owner makes account 30 a moderator).

## 3. Usability tasks for the CP-09 phone turns (file 1 §4, plan §8.3)

**Rules for every task:**
- **Fixture paths only** (P2, "real accounts are not test data"): no save, send, invite, report, upload, join or role change on a real Verse or account.
- Each task is run on **both phones**, in each recipe's **canonical layout**, plus one other layout per recipe, rotating so all 9 are covered across the three recipes.
- Each task is run for the **tiers named**; tiers absent from the phone use the authorized fixture.
- Record for each:
  - pass or fail against its acceptance line;
  - the time to first correct tap;
  - any copy the tester had to guess.
- A failing task becomes a finding with its register ID. Nothing is fixed on a real account.

### 3.1 Reader (Reading Room canonical; then Ink Archive or Broadsheet)

| # | Tier | Task | Acceptance (observable) | Rows |
|---|---|---|---|---|
| R1 | owner | Find how many setup steps are left, and open the next one | Overview shows "Setup steps left" with a true count. Setup lists Reader's steps with done / to do / not checked; the step opens its editor; Back returns to Setup | 97, 108 |
| R2 | owner | Change the archive's display name, then the description | Each field shows its current value. The save says what happened to each (saved, not saved, or can't confirm); a fresh open shows the saved values; Back returns to the panel page | 112–113 |
| R3 | owner | Write an archive note the screening refuses | The refusal names the note ("Note 2 was not accepted…"); no note is saved; the text is kept | 114, 77 |
| R4 | owner | Feature a work from the panel | It opens the archive's own operation and returns to the panel. The featured work is visible after a fresh open | 117 |
| R5 | moderator (fixture) | Review a report on a work: see the reason and target, decide | Reason and target together; the decision updates the queue and gives a truthful result; a second device's decision shows "decided by someone else" | 28–34, 118 |
| R6 | member | Report this Verse; then find what you can do here | The report reaches its destination (no dead page). About shows the archive's description and only the member's actions | 19, 109–110 |
| R7 | owner | Read Activity and Health | "Changes to this Verse" shows who, what and when. Technical activity is one level down. Health shows availability **and** freshness; stale is never "fine" | 104–107 |

### 3.2 Channel Hub (Switchboard canonical; then Stage Forward Rail or Community Map)

| # | Tier | Task | Acceptance (observable) | Rows |
|---|---|---|---|---|
| H1 | owner | Create a channel from the panel | The focused page opens **without the keyboard**. Fields and Save stay above the keyboard when it opens; the new channel is listed after Save; Back returns to the list | 123–131 |
| H2 | owner | Make a channel members-only to read, then check the restricted list | The policy shows its current value. Restricted channels lists it with "read mod · write …" in words | 127, 37 |
| H3 | owner | Approve, then withdraw, a channel access request (fixture) | "Channel requests waiting" leads to the request. Approve shows the grant; withdraw says it is kept as history; each fresh read agrees | 23–27, 96, 132 |
| H4 | moderator (fixture) | Time a member out for 30 minutes, then end it | The member is unmistakable and the consequence is shown before confirming. The member's page shows the timeout, then none; a moderator can't act on a peer | 11–15 |
| H5 | owner | Give a member a custom role, then see what it allows | The role's permissions are grouped and worded. The member's page shows the role after a fresh open; an unknown or duplicate change is refused in place | 1–10 |
| H6 | owner | Change "Comments on Main" and confirm it | The current value is shown; the save says what changed. An unconfirmed save offers "Check current setting" and **never ends stuck** (CP07-COMMENTS-STUCK-01) | 99 |

### 3.3 Showcase (Home Rail canonical; then Cabinet or Promenade)

| # | Tier | Task | Acceptance (observable) | Rows |
|---|---|---|---|---|
| S1 | owner | Edit the wall statement from the panel | "Wall identity" opens the wall's editor; Save returns to the panel's page; the statement shows after a fresh open | 134 |
| S2 | owner | Feature a work, then change a series label | "Works, series and featured" opens the wall's operations. Featuring one work un-features the other; Back returns to the panel | 135–137 |
| S3 | owner | Add a material and find it on the shelf | The material appears on the shelf. A held upload says "Awaiting review" or "Being checked" (or "Its check hasn't started", S2-26) and never "Done" | 63, 138, 88–93 |
| S4 | owner | Find why an image doesn't show | Held, refused, failed and not-found read differently. The next action is given; no internal token appears | 51, 65, 142 |
| S5 | member | Report the wall, and leave the Verse (fixture) | The report reaches its destination. Leave asks once, names the Verse and lands on Main; the persona is kept for rejoining | 19, 74 |

### 3.4 OS text scale at about 130% and 200% (both phones)

- **Owner's word given (27 Oct): normal-range sizes only.** A16: one or two steps above the default font size, never the maximum. iPhone: one or two Larger Text steps above the default, never the accessibility sizes. Record the original setting first, check the pages, and restore it straight away with before/after evidence; touch no other setting. The 200% checks stay in-app (CSS) and in a simulator. The iMac's 200% CSS stress (#950) is **not** OS Dynamic Type.
- **Pages:** Overview, Insights, Health, Activity, Members (roster → member page), Roles editor, Reports (decision sheet), Resources (detail and edit), Setup, About, the Hub channel form, and the Reader report sheet against the keyboard (still open in file 1 §7.1).
- **Acceptance (plan §8.3):**
  - no clipped labels and no truncated values without a way to read them;
  - Save and errors stay reachable above the keyboard;
  - no off-screen reveal or whole-document movement;
  - row targets of at least 44pt (iOS) or 48dp (Android);
  - screen-reader order equals visual order, and toggles announce their state.

### 3.5 A16 results per task (android #966, round `02a61e7b`, product `c5ec369a`)

Android ran §3's tasks on the A16 against fixtures. Its per-clause results are in `stage2/android/cp09-a16-proof-table.md` §1; this is the summary. The iPhone runs these tasks in its CP-09 turn.

| Task | Pass | Fail | Partial | Unverified | What is open |
|---|---|---|---|---|---|
| R1 Setup count → step → Back | 3 | **1** | | | **CP09-SETUP-BACK-01** (P2, client): Back from "Add first reference" lands on Resources, then the panel index, not Setup |
| R2 Archive name and description | 4 | | | | |
| R3 Refused note | 2 | | | | |
| R4 Feature a work | 2 | | | 1 | A fresh reopen of the featured list wasn't captured |
| R5 Moderator report decision | 1 | | 1 | 1 | The moderator path ran on the owner's fixture; a second-device conflict was not staged |
| R6 Member report and About | 2 | | | | |
| R7 Activity and Health | 3 | | | | |
| H1 Create a channel | 4 | | | | |
| H2 Read policy and restricted list | 1 | | | 1 | The restricted list fixture is static (the server half is D: PW G8) |
| H3 Approve and withdraw access | | | | 3 | Not run on the A16 (the server half is D: PW X0–X11) |
| H4 Timeout and end it | 3 | | | | |
| H5 Custom role | 2 | | | 1 | An unknown or duplicate change wasn't re-run (F and earlier physical evidence carry) |
| H6 Comments on Main | 2 | | | | |
| S1 Wall statement | 3 | | | | |
| S2 Feature and series | 3 | | | | |
| S3 Add a material | 1 | | | 1 | No full-host write of the material onto the shelf |
| S4 Why an image doesn't show | 1 | | 1 | | Only the held and refused states were shown; failed and not-found weren't |
| S5 Report the wall, Leave | 2 | | | 1 | Landing on Main after Leave not observed (retention and rejoin: D) |

**Totals:** 39 clauses pass, 1 fails (CP09-SETUP-BACK-01), 2 partial, 9 unverified.

**Also found:** **CP09-A16-REPORT-SAFEAREA-01** (P2, client). At OS text 1.08 with the keyboard open, the Reader report sheet's title and close sit under the status bar; Details and Send stay reachable.

**OS text size on the A16:** android set 1.0 → **1.08** → back to 1.0, within the owner's normal range, and checked the listed pages. The safe-area P2 above is the one finding.

**Neither new P2 touches a contract** (server round-contract #969). A fix that moves a frozen body comes to the server as one freeze delta.

## 4. Register IDs, proposed states

| ID | Proposed |
|---|---|
| CP-09 (assembly) | **delivered (source/doc):** 142 rows with S/F/I/D/P per link, the A16 and iPhone columns, the three gates and the task scripts |
| CP09-SRV-GAPS-01 | G1–G8, G10, G12, G16 **D** (turn 33). G11, G13–G15, G17–G20 **deferred-with-disposition** |
| CP09-SRV-GAPS-02 | G23 **D** (turn 35: PW G23 ×4, 102/102; the negative control fails). G21 and G22 **deferred-with-disposition** (Main card loader / enter projection outside the harness; both reads observed on the A16) |
| CP09-SETUP-BACK-01, CP09-A16-REPORT-SAFEAREA-01 | **reported (P2, android, client-only)** |
| CP09-PHONE-01 | **reported:** the client halves in §2.1 (1)–(2) and every DB gap in §2.3, for the CP-06/07 phone passes and the CP-09 phone turns |
| CP09-UP-REVIEW-01 | **reported:** one presentation review per family (CP-04, CP-05, CP-06/07) against §3 |
| CP09-TEXTSCALE-01 | **owner word given** (27 Oct): normal-range sizes only, restored straight away (§3.4) |

## 5. Limits

- **This is an assembly of existing evidence.** It runs no new device check. The only new run is `readerWorkMutationPgProof` 13/13 (Reader feature).
- **Re-coding is mechanical** (strongest code per cell). A cell android or the iMac wrote as "S/F" counts as F; where a P cell names a pending part, it is **P½**.
- **CP-06/07 has both install columns:** the A16 from round `ac94b2eb`; the iPhone from the iMac's #962 (iMac P2 cells re-coded: "not exercised", "presentation/destination/projection only" count as P½).
- **Turn-35 recount:** a P cell that says "F only", "I only" or "harness" counts as **P½**. That moves four CP-05 cells from P to P½, so "both phones" is 15, not turn 34's 19.
- **No owner acceptance is implied** by any "met".

## 6. Skills used (Impeccable `08d5b470`, text only)

- *clarify* › "Labels": every task's acceptance line is what a person sees ("says what happened to each field"), not a code.
- *harden* › "Edge cases": each task includes its failure branch (refusal, held, decided elsewhere, stuck check) and no real-account write.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn` (the task rotation covers all 9 layouts across both phones for CP-09).
