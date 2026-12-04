# State report: Rora on the App Store, READ-ONLY (#2950)

iMac agent, exec imac-mx8awsbr-lmtpu, read at **2026-12-04 01:25-01:40 UTC**.
- Source: the App Store Connect API with the Rora team key (Admin, JWT in memory only), app **6839752537**
  ("Rora Social"), plus Apple's public iTunes lookup (`itunes.apple.com/lookup`, one call per storefront).
- **GET only:** the tool disables any other request method.
- Nothing was created or changed: no Analytics request, no TestFlight or app setting.
- Aggregates only: no tester, reviewer or user identity.
- Cutoff: the last complete UTC day, **2026-12-03**.
- iOS **1.0.0 (2220)** went live **2026-12-01 00:07:25Z** (`currentVersionReleaseDate`, UTC).

## Headline

| Metric | Value | Status |
|---|---|---|
| Live territories | **15 of 15**, all `AVAILABLE`, price **Free** | measured |
| Ratings | **1 rating** in total: Singapore, average **5.0**. 0 in the other 14 storefronts | measured (public lookup) |
| Written reviews | **0** | measured (API) |
| TestFlight | **1** tester (internal, **installed**), **0** external. 2220: 1 install, **18 sessions**, **0 crashes**, **0 feedback** | measured |
| Crashes / diagnostics, 2220 (App Store) | **No data yet**: 0 diagnostic signatures; power and performance metrics empty | measured (empty) |
| Downloads (Sales and Trends) | **Unavailable**: the API requires the account's **vendor number** | gap |
| App Analytics (First-Time Downloads, Product Page Views, Sessions, Active Devices) | **Unavailable**: no Analytics Reports request exists. None was created | gap |

## 1. Sales and Trends (SALES / SUMMARY / DAILY, WEEKLY): UNAVAILABLE

- **Request:** `GET /v1/salesReports`, frequency DAILY, reportType SALES, reportSubType SUMMARY, reportDate 2026-12-01,
  version 1_1.
- **Answer:** **HTTP 400** `PARAMETER_ERROR.REQUIRED`: "The parameter 'filter[vendorNumber]' is required but was not
  provided".
- **Why:** no API call returns the vendor number. It appears only in App Store Connect › Payments and Financial
  Reports (top left).
- **Role:** the key is Admin, which may read sales reports. That can't be confirmed until the vendor number is
  given.
- **Time zone:** Sales and Trends days are **Pacific Time**. The PT day 2026-12-03 ends at 2026-12-04 08:00Z, so its
  daily report wasn't due yet at the time of this read.
- **Not measured:** units by Product Type Identifier and by country, for 2026-11-30 to 2026-12-03 and the week.
- **To finish:** the owner gives the vendor number (8 digits; not a secret). The iMac runs
  `state.py OUT <vendor>`, read-only. The script already asks for each day and both weeks; Apple's weeks end on
  Sunday, so 2026-11-29 and 2026-12-06.
- **Product Type Identifier codes, for reading the report** (iPhone-only app; Apple's reference "Product type
  identifiers" lists the exact labels):

| Code | Meaning |
|---|---|
| `1` | **first-time download** of an iPhone app. This is what "downloads" usually means |
| `3` | **redownload**: the same Apple Account installs it again (new device, or reinstall) |
| `7` | **update** to a new version, by people who already have it |

  The `F` codes (`1F`/`3F`/`7F`) are the universal-app variants, and the `T` codes the iPad-only ones. Rora is
  iPhone-only (`UIDeviceFamily` [1]), so expect `1`, `3` and `7`. Count only `1` as new users. `7` stays 0 until
  the first update ships.

## 2. App Analytics: UNAVAILABLE (gap)

- **Request:** `GET /v1/apps/6839752537/analyticsReportRequests`.
- **Answer:** **0 requests**. None was created, per the request.
- **Not measured:** "First-Time Downloads", "Product Page Views", "Sessions", "Active Devices".
- **The owner's options:**
  1. **No setup:** App Store Connect › Apps › Rora Social › **Analytics** shows these metrics in the web UI.
     - The data lags by about a day.
     - Sessions and Active Devices count only people who share analytics with developers.
  2. **API access (for repeatable reports):** approve one `POST /v1/analyticsReportRequests` with accessType
     **ONGOING** for this app.
     - Apple then generates the reports, typically from the next day.
     - The iMac can download them read-only from then on.
     - This creates a setting, so it needs the owner's word.

## 3. Ratings and reviews: MEASURED

| Storefront | Ratings | Average | Written reviews |
|---|---|---|---|
| SG | **1** | **5.0** | 0 |
| US, CA, AR, CL, CR, TT, JP, KR, HK, NZ, CH, PH, MY, KE | 0 | (none) | 0 |

- **Ratings:** Apple's public lookup per storefront (`userRatingCount`, `averageUserRating`; current version).
- **Written reviews:** API `customerReviews`: **0** in total, so there are no themes to paraphrase.

## 4. TestFlight: MEASURED

| Item | Value |
|---|---|
| Groups | 1: "Rora team", **internal** (all builds). No external group |
| Testers | internal **1** (state **INSTALLED**); external **0** |
| Builds | **2220** (1.0.0): VALID, internal IN_BETA_TESTING, external READY_FOR_BETA_SUBMISSION (never submitted). **2219** (2.2.19): EXPIRED (29 Nov) |
| 2220 usage (`betaBuildUsages`, window 2025-12-04 to 2026-12-04, dates as Apple gives them) | invites 1, **installs 1, sessions 18, crashes 0, feedback 0** |
| 2219 usage | invites 1, installs 0, sessions 0, crashes 0, feedback 0 |
| Beta feedback: screenshot submissions | **0** |
| Beta feedback: crash submissions | **0** |

No feedback, so there are no themes.

## 5. Crashes and diagnostics for 2220 (App Store): NO DATA YET

| Source | Result |
|---|---|
| `GET /v1/builds/{2220}/diagnosticSignatures` | **0** signatures (hangs, disk writes, launches) |
| `GET /v1/builds/{2220}/perfPowerMetrics` | 200, `productData` **empty** |

- Apple fills both from devices that share analytics, usually days after release.
- App Store crash counts come from the Analytics "App Crashes" report, which needs the request from item 2, or from
  Xcode › Organizer.

## 6. Availability: MEASURED

| Item | Value |
|---|---|
| Version | 1.0.0: `READY_FOR_SALE` (`READY_FOR_DISTRIBUTION`); manual release, done 2026-12-01 00:07:25Z |
| Territories live | **15**: ARG CAN CHE CHL CRI HKG JPN KEN KOR MYS NZL PHL SGP TTO USA. All `AVAILABLE`, and all 15 storefronts list version 1.0.0 in the public lookup |
| New territories | `availableInNewTerritories` false |
| Price | **Free**: manual price 0.0 (the "Free" price point; no paid tier). Public lookup `price` 0.0 in all 15 |

**Age rating:**
- App Store Connect: the override is **16+** (`ageRatingOverrideV2` `SIXTEEN_PLUS`). The legacy `appStoreAgeRating`
  field reads `SEVENTEEN_PLUS`.
- **Apple's public lookup shows "17+"** (`contentAdvisoryRating` and `trackContentRating`) in all 15 storefronts.
- The legacy rating fields have no 16+ value, which likely explains it. What customers see on the iOS 26/27 product
  page wasn't checked here; a look at the live page on a device settles it.

## Gaps and next steps

1. **Vendor number** (owner): give it, and the iMac fills item 1 read-only.
2. **Analytics:** either read it in the web UI, or approve one ONGOING Analytics Reports request.
3. **Age rating display:** check the live product page on an iPhone. If it shows 17+ rather than 16+, review the
   age rating in App Store Connect.
4. Re-run in about a week, once Analytics and diagnostics have data.

## Evidence

`/Users/josh/Projects/rora-state-report-2026-12-04/`:
- `tools/state.py` (GET only);
- `evidence/state-aggregates.json` (aggregates only; sha256 prefix `e4fe30481d5aeb07`; 0 emails);
- `evidence/perfPowerMetrics-2220.txt`.

The API key and helper are the #2876 ones (`/Users/josh/Projects/rora-appstore-100-2220/tools/asc.py`).
