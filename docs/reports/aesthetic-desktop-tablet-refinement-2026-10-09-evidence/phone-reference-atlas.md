# Aesthetic Verse — phone reference atlas

Read-only reverse-engineering of the phone implementation so a desktop/tablet build can reproduce the same design language at larger sizes. Every claim carries `file:line` provenance. Paths are relative to `rora-frontend/src/` unless stated; `css:` means `verses/aestheticPhone/verse-aesthetic-phone.css`, `shell:` means `verses/aestheticPhone/AestheticPhoneShell.jsx`, and so on.

Mount condition: `verseNav.jsx:615-637` builds `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]` only when the verse slug is `aesthetics` and `useMobileViewport().isPhone` is true; that hook's query is `(max-width: 599.98px)` (`main/mobile/useMobileViewport.js:3`). `verseNav.jsx:6004-6009` renders `<AestheticPhoneShell verseName>` inside that root. Every selector in the phone stylesheet hangs off that root (`css:4-8`).

Scope of this pass: all 8,398 lines of the CSS and all 16 JSX/JS files were read. Sections 4.3–4.7 (Post Focus, Messages, Profile/Boards, Composer, Explore) were inventoried by parallel read-only passes and condensed here.

---

## 1. Tokens

### 1.1 Custom properties declared on the phone root (`css:22-83`)

| Token | Value | Used for | Source |
|---|---|---|---|
| `--av-topbar-h` | `50px` | topbar height, full-route bar min-height, profile sticky offsets | css:24, 174, 5745, 6343, 6602 |
| `--av-tabbar-h` | `58px` | tab bar list height | css:25, 1669 |
| `--av-tabbar-total` | `calc(58px + env(safe-area-inset-bottom))` | tab bar outer height | css:26, 1644 |
| `--av-tab-clear` | `86px` | bottom padding of every scroller so the last row clears the tab bar | css:27, 304, 1110, 1120, 2025, 2188 |
| `--av-safe-top` / `--av-safe-bottom` | `env(safe-area-inset-*)` | chrome padding, sheet max-height, float controls | css:28-29, 175, 1645, 2376, 2379 |
| `--av-z-base` … `--av-z-call` | 0 / 20 / 30 / 40 / 45 / 50 / 60 / 80 | z-layer scheme (base, chrome, tabbar, backdrop, sheet, full-screen route, modal, call) | css:32-39 |
| `--av-bg` | `#020203` | runtime background, Post Focus, composer, chat detail, profile post viewer | css:46, 78, 1786, 3232, 4425, 6594 |
| `--av-bg-soft` | `#030304` | profile hero base | css:47, 5976 |
| `--av-panel` | `rgba(6,6,8,.94)` | feed/result cards, search field, history box, inbox rows, avatar fallbacks | css:48, 536, 900, 935, 4239, 6685 |
| `--av-panel-strong` | `rgba(3,3,5,.98)` | Post Focus hero under-gradient, empty media | css:49, 1815, 6743 |
| `--av-ink` | `rgba(245,242,236,.96)` | primary text | css:50 |
| `--av-ink-mute` | `rgba(228,224,216,.62)` | secondary text, kickers, hints | css:51 |
| `--av-glass` | `rgba(5,5,7,.88)` | elevated chrome: tab bar, composer header/toolbar, chat header/composer, reply bar, selection/dirty bars, tracker tabs | css:56, 1646, 3258, 3861, 4444, 5276, 5486, 7333, 7528, 8344 |
| `--av-glass-strong` | `rgba(2,2,4,.96)` | chat pending-files strip | css:57, 5440 |
| `--av-surface` | `rgba(255,255,255,.024)` | resting icon chips, state boxes, discovery/trending cards, inbox empty, profile empty | css:58, 228, 780, 1309, 1402, 4199, 6401 |
| `--av-surface-2` | `rgba(255,255,255,.042)` | hover of topbar icon btn, resting feed icon btn, inbox group btn | css:59, 239, 418, 4102 |
| `--av-surface-3` | `rgba(255,255,255,.066)` | hover of feed icon btn | css:60, 429 |
| `--av-card` | `rgba(255,255,255,.028)` | tracker cards, locked panel | css:61, 7573, 8023 |
| `--av-border` | `rgba(255,255,255,.105)` | visible structure (state boxes, discovery cards, dashed empties, pending strip) | css:67 |
| `--av-border-soft` | `rgba(255,255,255,.065)` | quiet dividers (icon btn rest, breakdown cards, bubbles, day label, avatar ring) | css:68 |
| `--av-glass-border` | alias of `--av-border` | legacy alias used by most card/sheet borders | css:69 |
| `--av-accent` | `#d96f68` (muted ember) | eyebrow, active tab icon, unread badges, like/send, progress bar, focus rings | css:71 |
| `--av-accent-soft` | `rgba(217,111,104,.18)` | active tab icon fill, profile vibe pill, delete-confirm pill | css:72, 1732, 6062, 5154 |
| `--av-gold` | `#d6b56a` | tracker-only language: hero, meters, chips, pinned rooms, breakdown badge, saved board | css:73 |
| `--av-bone` | `#efe6d8` | primary action fill (CTA buttons, active segments, self bubble, send, Compose FAB) | css:74 |
| `--av-display` | `"Playwrite IS", "Cormorant Garamond", "Cormorant", "Times New Roman", serif` | titles, names, sheet titles, avatar initials, numerals | css:75 |
| `--av-body` | `"Inter", system-ui, -apple-system, "Segoe UI", sans-serif` | everything else | css:76 |

Runtime-set properties (not in the root block): `--mobile-keyboard-inset` (written by `main/mobile/useKeyboardInset.js:48-88`; read at `shell:300-302` to flip `data-keyboard-open`), `--av-sheet-stack-index` (inline on each sheet, `AestheticBottomSheet.jsx:323`; consumed at `css:2346`), `--av-chip-ink/-border/-bg/-button` (inline on the feed search chip, `Feed.jsx:192-202`; consumed at `css:500, 510-512`), and `--av-line` (read with a fallback at `css:8167` but never defined — see §10).

Fonts are self-hosted: `index.html:22` links `/fonts/rora-fonts.css`; `public/fonts/rora-fonts.css:52-58` declares **Playwrite IS as a variable face, weight 100–400, normal style only**. Consequences: the 380/360 weights the phone uses are real; `font-weight: 500` and `font-style: italic` on display text are browser-synthesized, and the trailing override at `css:8371-8393` deliberately resets many title surfaces back to `font-style: normal; letter-spacing: 0; line-height: 1.28; padding-block: 2px` because Playwrite has tall ascenders/descenders. Inter ships at 400/500 (`rora-fonts.css:205-222`); 600/650/700/750 are synthesized.

### 1.2 Literal colours used alongside the tokens

| Role | Values | Source |
|---|---|---|
| Ink on bone / on accent | `#1a0e0a` (most), `#1a110a`, `#1a1410`, `#19100d`, `#1b110d`, `#17100d` | css:289, 434, 810, 1748, 3357, 4795, 5880, 6134 |
| Solid chrome bar | `#050507` | css:180, 5751, 6338, 6608 |
| Exit red (topbar) | text `#ff7a7a`; bg `rgba(255,88,88,.10)` → `.16`; border `rgba(255,88,88,.28)` → `.48` | css:263-273 |
| Destructive / error | bg `rgba(214,70,70,.10/.18/.24)`, border `rgba(214,70,70,.32/.42)`, text `#ffe3d8` / `#ffd3cf` / `#ffb6b6` | css:3001-3031, 3388-3390, 3998-4001, 4155-4158, 4594-4598, 5417-5419, 5697-5699 |
| Sheet danger button | `rgba(224,88,88,.16)` / border `.44` / text `#ffe2da` | css:5872-5876 |
| Comment error | `rgba(242,92,92,.10)` / border `.34` | css:2804-2807 |
| Hide chip | text `#ffd6d6`, border `rgba(242,92,92,.34)` | css:700-701 |
| Liked heart | `#ff9eae` | css:693 |
| Vibe tag text | `#ffd9c8` (tags), `#ffe2d8` (feed vibe chip) | css:504, 2126, 2564 |
| Board chip text | `#ffe8ad` with gold border `rgba(214,181,106,.28)` | css:655-656 |
| Presence | online `#6fd28e`, idle `#d6b56a`, dnd `#d86d6d`, offline `rgba(160,160,160,.72)` | css:4325, 4524, 4536-4546 |
| Float control ink | `#f7f2ea`, `#f5f0e8` | css:1903, 1946, 1973, 3073 |
| Decorative gradient families (discovery/trending/style cards) | ember `rgba(217,111,104,.16)`, pink `rgba(255,170,196,.16)`, teal `rgba(127,191,173,.14)`, violet `rgba(163,129,255,.16)`, gold `rgba(214,181,106,.15)` | css:1307-1326, 1417-1431, 1523-1537 |
| Search-chip tone palette (JSX) | goth violet, y2k cyan, soft pink, grunge rust, scene green, dream lilac — ink/border/bg/button quads | Feed.jsx:147-190 |
| Root texture | two radial vignettes ember `.016` and gold `.012`, `mix-blend-mode: screen`, `position: fixed` | css:89-99; composer repeats at 3238-3249 |

### 1.3 Radii (distinct values and where)

- `999px` pills: chips, badges, avatars, tab FAB, float buttons, dots, grips, CTA buttons, state buttons (css:290, 462, 1746, 1902, 2045, 2122, 2422, 2835, 6061, 6432).
- `18px`: sheet card top corners `18px 18px 0 0` (css:2382); chat bubbles `18px 18px 18px 6px` / mirrored (css:4777, 4792); placeholder panel (css:1609); settings avatar tile (css:8297).
- `14px`: `.av-phone-state` boxes (css:779), breakdown lede (2519), composer empty tile (3508), inbox empty (4198), profile private/empty (6400), chat edit box (5165).
- `12px`: tab icon chip (1705), discovery card (1305), related panel (2193), loader/error (2304), composer tiles/inputs/rows/sheet options/buttons (3540, 3645, 3783, 3953, 3985), inbox row (4241), inbox segments (4118), chat input (5527), chat image attachment (4835), quote chip (5209), lightbox back (5397), tracker card/tabs/relationship/locked (7572, 7527, 7684, 8022).
- `11px`: topbar icon button (231), tracker thumb (7777), tracker person (7855).
- `10px`: feed icon btn (416), search history (969), trending/style cards (1401), action buttons (2168, 2987), board rows (2890), composer alert/progress/tag input/tool btn (3379, 3416, 3707, 3877), inbox error (4157), row glyph (4276), chat back (4462), attach/send (5501, 5550), full-route icon (5804), sheet buttons (5865), profile actions/tabs/segments (6132, 6323, 6337 `0 0 10px 10px`), tracker signal/node (7629, 7942).
- `9px`: profile inline state (6451), tracker rep (7668), tracker tab (7540), node detail (7997), settings media label (8317).
- `8px`: feed/result cards (535), feed skeleton (744), search field (898), history rows (934, 957, 1014), notices (1049), segments (1080), user row (1182), related cards (2249), comment inputs/errors (2784, 2799), tile actions (3587), attachments (4818), pending items (5453), chat-sheet members (5638), profile rail (6173), board card (6949), settings rows/banner (8118, 8280), tracker hero/meter/metric/chips (7380, 7417, 7470, 7491), activity request/selection buttons (7315, 7350).
- `6px`: segment buttons (1088), lightbox image (5383), board cover tile (6961), board masonry tiles (7111).
- `5px`: profile grid caption (6558), pending thumb (5465). `4px`: profile grid item (6497). `50%`: circular avatars (4293, 4720, 7865).

The family: **pills for actions and labels, 8px for media cards, 10–12px for rows/inputs/sheet options, 14px for state boxes, 18px for sheet tops and bubbles.**

### 1.4 Spacing rhythm

- Page gutter `16px` (`css:304` content padding `16px 16px 86px`; sheet card `4px 16px calc(safe + 16px)` at 2379; full-route bodies `16px 16px calc(safe + 18px)` at 6934).
- Section gap `14px` (feed/explore/inbox/profile/tracker body: 365, 4024, 5940, 7369); composer body `16px` (3446); chat list `14px` (4612); activity scroll `18px` (7148).
- Card/list gaps `8–10px` (masonry column gap 10 at 526, board grid 10 at 6941, lists 8 at 2866/4180); profile grid `3px` (6485); board masonry `5px` (7099).
- Internal paddings: `12px 14px` sheet rows (3952), `10px 12px` list rows (2888, 5683), `9px 12px` inbox rows (4238), `12px` settings rows (8116), `14px` meters (7415), `16px` tracker cards (7570), `20px` tracker hero (7378), `22px 20px` state boxes (777).
- Min heights: `32px` chips (456), `34px` segments/secondary buttons (951, 1086, 6126), `36px` CTA (806), `38px` icon buttons (408, 4095), `40px` topbar/float/attach/send (221, 1894, 5494), `42px` comment compose (2833), `44px` search field and action buttons (895, 2155, 3875), `46px` action-list rows (2984), `52px` delete confirm (3010), `64–66px` list rows (4237, 7199).

### 1.5 Shadows

| Where | Declaration | Source |
|---|---|---|
| Compose FAB (elevated tab) | `0 8px 22px rgba(0,0,0,.42), inset 0 0 0 1px rgba(0,0,0,.05)`; active → `0 8px 22px rgba(217,111,104,.32)` | css:1749, 1764 |
| Active tab icon ring | `inset 0 0 0 1px rgba(217,111,104,.32)` + `scale(1.03)` | css:1734-1735 |
| Floating hero buttons | `0 4px 14px rgba(0,0,0,.35)` | css:1907 |
| Sheet card | `0 -22px 48px rgba(0,0,0,.52)` | css:2383 |
| Chat bubble | `0 10px 26px rgba(0,0,0,.18)` | css:4779 |
| Jump-to-new pill | `0 12px 28px rgba(0,0,0,.46)` | css:5356 |
| Profile avatar | `0 14px 32px rgba(0,0,0,.45)` + `2px solid rgba(239,230,216,.72)` border | css:6014, 6020 |
| Profile vibe banner | `0 10px 26px rgba(0,0,0,.28)` | css:6082 |
| Sticky profile tabs | `0 12px 24px rgba(0,0,0,.34)` | css:6339 |
| Card caption text | `text-shadow: 0 1px 8px rgba(0,0,0,.72)` | css:717 |
| Rings | online dot `0 0 0 2px rgba(8,8,10,.95)` (4326); composer avatar `0 0 0 1px rgba(255,255,255,.10)` (3327); discovery active `inset 0 0 0 1px rgba(217,111,104,.40)` (1363); tracker pulse `0 0 0 7px` gold fade (6263-6267) |

### 1.6 Backdrop blur

`blur(18px) saturate(140%)` is the chrome standard (tab bar 1648, composer header/toolbar 3260/3863, chat header/composer 4446/5488, full-route bar 5753, post-viewer bar 6610). Others: `16px` related panel (2195); `14px` search field (901) and `14px saturate(135%)` search overlay (1112); `12px saturate(150%)` float buttons (1905); `12px` vibe banner + tracker tabs (6083, 7529); `10px` on-media chips/arrows (651, 687, 1948, 1975); `8px` gallery dots (1992); `3px` chat lightbox (5375); `2px` sheet scrim (2366).

### 1.7 Z-layer usage

Base 0 content (`css:297`) → chrome 20 topbar (173) → tabbar 30 (1643) → sheet/backdrop tokens 40/45 are declared but the unified sheet uses **`calc(60 + stack index)`** (2346) → full routes 50 (1784, 3229, 4416, 5731) → profile post viewer 52 (6588) and its hosting content lifted to 51 (308-310) → immersive viewer 55 (3038) → chat lightbox 60 (5369). Local stacking: explore sticky 5 / overlay 4 (858, 1109); hero float buttons 4 (1908); profile sticky bar 21, tabs 22 (5957, 6330); chat jump pill 3 (5342).

### 1.8 Icons

lucide-react everywhere. Global floor `stroke-width: 1.9` + `vector-effect: non-scaling-stroke` + `flex-shrink: 0` on every lucide svg (`css:125-137`); `2.1` inside anything whose class contains `__iconBtn`, `__floatBtn`, `__attach`, `__send`, `__back`, `__close`, `__galleryArrow`, `__expandBtn` (`css:141-147`). Sizes: topbar 20px (`css:252-258`, JSX `size={20} strokeWidth={2}` / exit `2.4` at Topbar.jsx:69, 81, 97); tab 22px, elevated 24px, stroke 2 active / 1.6 inactive (TabBar.jsx:86-87; css:1717, 1753); feed header 18px stroke 2 (Feed.jsx:579, 589; css override 1.8 at 423); card stats 15px (Feed.jsx:745, 749); chip close 13px (600, 613); hero float 2.2 (css:1913); full-route bar 20/19px (Activity.jsx:324, Settings.jsx:255, Tracker.jsx:409-417); tracker tab 15px + lock 11px (Tracker.jsx:483-485).

---

## 2. Type scale

Display = `--av-display` (Playwrite IS), Body = `--av-body` (Inter). "→normal" means the `css:8373-8393` override removes the italic and sets `line-height 1.28; padding-block 2px`.

| Role | Family | Size / line | Weight / style / tracking | Source |
|---|---|---|---|---|
| Topbar eyebrow ("✦ Aesthetic") | Body | 0.66rem | uppercase, ls .18em, accent | css:191-197 |
| Topbar title | Display | 1.18rem / 1.32 | 380 normal; nowrap ellipsis | css:199-211 |
| Feed kicker | Body | 0.68rem | uppercase, ls .16em, mute | css:381-388 |
| Feed H2 ("For you") | Display | 1.78rem / 1.24 | 380 normal | css:390-399 |
| Inbox H2 / kicker | Display | 1.85rem / 1.0; 1.32rem / 1.0 | 500 italic→normal | css:4044-4075, 8381-8382 |
| Tracker hero H2 | Display | 2rem | 500 italic | css:7396-7403 |
| Profile name H2 | Display | 1.65rem / 1 | 500 italic, `overflow-wrap: anywhere` | css:6036-6044 |
| Settings group H2 | Display | 1.36rem | 500 italic | css:8105-8111 |
| Placeholder/empty-state H3 | Display | 1.32rem / 1.05 | 500 italic→normal | css:788-795, 8373 |
| Sheet titles | Display | 1.28rem (post), 22px (composer), 1.22rem (generic), 1.18rem (chat h4) | italic (post), →normal for composer/chat | css:2456-2461, 3922-3928, 5841-5847, 5578-5586 |
| Full-route bar title | Display | 1.18rem | italic, centered, ellipsis | css:5757-5767 |
| Chat title | Display | 1.18rem / 1.05 | 500 italic→normal | css:4549-4561 |
| Author name (Post Focus) | Display | 1.16rem / 1.05 | italic→normal | css:2084-2093 |
| Discovery card label | Display | 1.08rem / 1.3 | 380 normal, nowrap | css:1344-1359 |
| Trending/style card title | Display | 1.02rem / 1.28 | 360, clamp 2 | css:1476-1488 |
| Related header / empty spans | Display | 1.2rem | italic | css:2207-2212, 4640-4646 |
| Profile stat numerals | Display | 1.1rem; followers/following 1.38rem / 0.95 (→1.18) | italic→normal | css:6203-6214, 8395-8398 |
| Tracker meter/signal values | Display | 1.2rem; lately identity 1.35rem; relationship 1rem | 500 italic | css:7429-7436, 7641-7648, 7738-7745 |
| Avatar initials | Display | 1.05–1.1rem; profile 2.1rem; related tile 2rem; tracker thumb 1.6rem | italic | css:2067-2069, 4311-4314, 6018-6019, 2280-2284, 7794-7796 |
| Section head (Explore) | Body | 0.74rem | uppercase, ls .12em, mute; `em` accent | css:1234-1256 |
| Breakdown / tracker card H3 / rec label | Body | 0.68–0.7rem | 700 (breakdown), uppercase, ls .12–.14em; tracker in gold | css:2543-2551, 7576-7584, 7835-7841 |
| Tab bar label | Body | 0.62rem | uppercase, ls .08em | css:1721-1725 |
| Chips | Body | 0.78rem / 1; inner `span` 0.62rem uppercase ls .12em @ .72 opacity; `b` 650 | | css:454-488 |
| On-media pills (author/board/hide) | Body | 0.66rem / 1 | author link 650 | css:637-652, 8192-8205 |
| Card stats | Body | 0.72rem | | css:674-690 |
| Card caption | Body | 0.78rem / 1.28 | clamp 3 lines, text-shadow | css:704-731 |
| Empty/error copy | Body | 0.86rem / 1.46 (state p); 0.84rem (results empty); 0.8rem / 1.4 (discovery empty) | mute | css:797-802, 1138-1149, 1270-1285 |
| State CTA | Body | 0.86rem | 600, bone pill | css:804-815 |
| Notice/inline alert | Body | 0.78rem / 1.4; button `700 0.72rem/1` | | css:1040-1071 |
| Inputs | Body | **16px** (iOS zoom guard), chat input / 1.32 | | css:107-112, 913, 2840, 3650, 3712, 5521, 5927, 8139 |
| Post caption | Body | 0.95rem / 1.42 | | css:2101-2107 |
| Vibe tag | Body | 0.72rem | ls .04em, `#ffd9c8` | css:2116-2132 |
| Action bar labels | Body | 0.7rem; `span` 0.72rem | ls .04em | css:2153-2177 |
| Comment name / text / meta | Body | 0.82rem 700 / 0.88rem 1.4 / 0.72rem 500 | owner badge 0.62rem 700 bone | css:2712-2751 |
| Action-list rows | Body | 0.92rem | destructive `#ffb6b6` | css:2979-3003 |
| Composer eyebrow / labels | Body | 11px | uppercase ls .12em | css:3290-3299, 3633-3639, 3680-3689, 3807-3812 |
| Composer body text | Body | 13px (author, alerts, tile actions), 14px (publish 600, rows, sheet), 12px (hints, chips, progress), 10px tile badge 600 uppercase ls .08em | | css:3306-3313, 3346-3364, 3561-3574, 3742-3768, 3814-3818 |
| Inbox segment / row title / sub / time | Body | 0.84rem 600 ls .03em / 0.96rem 600 ls .01em / 0.78rem / 0.7rem | | css:4122-4140, 4352-4386 |
| Chat bubble text | Body | 0.92rem / 1.4 | pre-wrap, overflow-wrap anywhere | css:4770-4787 |
| Chat meta / name / day label / reply / edited | Body | 0.72rem / 0.78rem 600 / 0.68rem / 0.68rem @ .45 opacity / 0.64rem italic | | css:4747-4763, 4670-4679, 5078-5094, 5111-5116 |
| Quote / reply-bar copy | Body | b 0.72–0.74rem 650; em 0.74–0.76rem mute | | css:5231-5246, 5297-5312 |
| Profile vibe pill | Body 0.72rem; label Display 0.86rem 500 italic ls .01em; status 0.62rem uppercase ls .06em gold | | css:6053-6110 |
| Profile bio / tabs / rail / stats labels | Body | 0.9rem / 1.35; 0.78rem; 0.68rem; 0.67rem (0.74rem for follow counts) | | css:6154-6160, 6346-6356, 6304-6313, 6216-6228 |
| Profile post author / caption / comments | Body | 0.88rem 650 / 0.86rem 1.42 / 0.8rem | | css:6709-6717, 6837-6843, 6845-6863 |
| Board card meta | Body | b 0.86rem; em 0.72rem | | css:7004-7017 |
| Activity group header / row / request | Body | 0.68rem (not uppercase) / b 0.86rem 650, em 0.74rem / b 0.82rem, em 0.72rem, buttons 0.72rem | | css:7180-7189, 7250-7267, 7300-7320 |
| Tracker labels | Body | hero p 0.78rem uppercase ls .12em gold; signal span 0.62rem uppercase ls .12em; insight 0.82rem / 1.45; person 0.86rem / 0.72rem / 0.68rem gold; node 0.66rem / 0.78rem / 0.7rem | | css:7387-7394, 7633-7656, 7599-7605, 7892-7912, 7963-7983 |
| Settings row label / hint / input | Body | b 0.92rem 500; small 0.72rem / 1.35; 16px | | css:8253-8265, 8129-8140 |

Truncation rules: single-line ellipsis on titles, names, chips `b` (max-width 180px, css:485), card author pills, row titles/subs, discovery labels, settings copy; `-webkit-line-clamp: 3` on feed captions (css:725-731); clamp 2 on trending/style titles and style descriptions (1478-1482, 1540-1544) and tracker thumb overlay (7816-7818); `overflow-wrap: anywhere` on comment text, bubbles, profile name, tracker values (2744, 4785, 6043, 7435).

---

## 3. Surfaces

### 3.1 Topbar (`css:168-291`)
`position: sticky; top: 0; z 20; height: calc(50px + safe-top); padding: safe-top 16px 0; grid 1fr auto; gap 12px; background: #050507; border-bottom: 1px solid var(--av-glass-border)`. Title slot = eyebrow + H1. Icon buttons `40×40; background var(--av-surface); border 1px solid var(--av-border-soft); radius 11px; transition background/border 120ms ease`; hover/focus → `--av-border` + `--av-surface-2`. Exit variant red (css:263-273). Unread badge `min-width 16px; height 16px; radius 999; background accent; color #1a0e0a; 0.62rem 600` at `top 4px; right 4px` (275-291).

### 3.2 Tab bar (`css:1638-1766`)
`position: sticky; bottom: 0; z 30; height var(--av-tabbar-total); padding 0 8px safe-bottom; background var(--av-glass); border-top 1px solid glass-border; backdrop-filter blur(18px) saturate(140%); transition transform 180ms ease, opacity 180ms ease`. Hidden state `[data-hidden="true"]` → `translateY(100%); opacity 0; pointer-events none` (1656-1660). Five equal columns (1667). Button: column flex, gap 2, `padding 5px 4px 6px`, mute ink, 180ms `cubic-bezier(.22,.72,.16,1)` on color/transform. Icon chip `32×32; radius 12px`; active → `background var(--av-accent-soft); color accent; inset ring rgba(217,111,104,.32); scale(1.03)` (1731-1736). Elevated Compose: `48×48 circle; background bone; color #1a110a; shadow 0 8px 22px rgba(0,0,0,.42)`; label hidden; active → accent fill (1742-1766).

### 3.3 Content scroller (`css:293-321`)
`.av-phone-content`: `overflow-y auto; overflow-x hidden; overscroll-behavior contain; padding 16px 16px 86px; contain: paint`; scrollbar hidden (312-315). `.av-phone-routePane` is the animated child (317-335).

### 3.4 Cards and tiles
- Masonry card (`css:529-539`): `break-inside avoid; margin 0 0 10px; overflow hidden; border 1px solid glass-border; radius 8px; background var(--av-panel)`. Media box `min-height 132px; background rgba(255,255,255,.04)` with a bottom gradient `::after` from `34%` down: `linear-gradient(to top, rgba(0,0,0,.82), rgba(0,0,0,.46) 58%, transparent)` (564-577). On-media pills: `padding 5px 7px; border 1px solid rgba(255,255,255,.12); radius 999; background rgba(0,0,0,.46); blur 10px; 0.66rem` (637-652); stats pills `min-height 28px; background rgba(0,0,0,.48)` (674-690).
- Result card (`css:1151-1160`): `height 126px; background linear-gradient(135deg, ember .12, gold .06), rgba(255,255,255,.04)`.
- Discovery card (`css:1292-1364`): `aspect-ratio 4/3; min-height 132px; radius 12px; border 1px solid --av-border; gradient family per index; img opacity .78; ::after linear-gradient(to top, rgba(0,0,0,.72), rgba(0,0,0,.12))`; active → ember border + inset ring.
- Trending / style rail cards (`css:1389-1558`): `radius 10px; border 1px solid --av-border; background --av-surface`; heights 174px / 132px; shade `linear-gradient(to top, rgba(0,0,0,.82), rgba(0,0,0,.18) 58%, transparent)`; `[data-has-image="false"]::before` decorative radial gradients (1443-1453).
- Related tiles (`css:2236-2284`): `aspect-ratio 4/5 (1/1, 3/4, 5/7 variants); radius 8px; background rgba(255,255,255,.04)`.
- Profile grid item (`css:6482-6583`): 3 columns, gap 3px, `radius 4px`, square via `::before padding-top 100%`; caption `em` overlay `rgba(0,0,0,.5); radius 5px; 0.62rem`; edit button `26×26; radius 8px; background rgba(0,0,0,.58); border rgba(255,255,255,.16)`.
- Board card (`css:6944-7017`): `padding 8px; radius 8px; background rgba(255,255,255,.04); border glass`; covers block `aspect-ratio 1; radius 6px; background #000`, 1 / 2 / 3 (first spans 2 rows) / 4-up with `gap 3px` (6956-6996).
- Tracker cards (`css:7567-7574`): `padding 16px; border 1px solid --av-border; radius 12px; background --av-card`. Tracker hero gold: `border rgba(214,181,106,.26); radius 8px; background linear-gradient(135deg, rgba(214,181,106,.18), rgba(255,255,255,.04)), rgba(255,255,255,.035); color gold` (7372-7385).

### 3.5 Chips, pills, segments
- Chip (`css:454-470`): `min-height 32px; padding 6px 8px 6px 10px; radius 999; 0.78rem; border 1px solid glass-border; background rgba(255,255,255,.04)`; close button `22×22` circle `rgba(0,0,0,.22)`. Vibe variant ember (503-507); search variant white-glass with inset ring (509-514).
- Vibe tag (`css:2116-2140`): `min-height 26px; padding 3px 10px; ember .12 fill / .32 border`; hover/active `.22 / .5`, 140ms.
- Gold badge (`css:2480-2495`): `padding 3px 9px; rgba(214,181,106,.14) fill / .42 border; 0.66rem uppercase ls .08em`.
- Segments (`css:1073-1098`, 4110-4146, 6315-6368, 7517-7555): outer `padding 3–4px; radius 8–12px; border glass; background rgba(255,255,255,.03–.035)`; buttons `min-height 34–38px; radius 6–9px; mute`; active → **bone fill with #1a0e0a/#19100d ink** (explore, profile, activity, settings, tracker) or **accent fill** (inbox segments 4142-4146).

### 3.6 Inputs
Search field (`css:888-926`): `min-height 44px; padding 0 10px; radius 8px; border glass; background --av-panel; blur 14px`; input transparent 16px; clear button `30×30` circle `rgba(255,255,255,.06)`. Text inputs: `border 1px solid glass-border; radius 10–12px; background rgba(255,255,255,.04–.05); padding 10px 12px; 16px` (3641-3652, 3704-3713, 5518-5534, 5918-5928); settings inputs darker `rgba(0,0,0,.28)` (8129-8140). Focus: caption `outline 1px solid accent` (3654-3657); chat input `border-color rgba(217,111,104,.55)` (5536-5539). Comment compose is a pill `height 42px; radius 999` (2831-2841). Switch (`css:3826-3852`): `34×20` track `rgba(255,255,255,.10)` → on `rgba(217,111,104,.55)`; knob `16px` bone, `translateX(14px)`, 120ms ease-out. Native checkbox `22×22; accent-color var(--av-accent)` (8147-8151).

### 3.7 Buttons
- Primary (bone): `background var(--av-bone); color #1a110a/#1a0e0a; border 0; radius 999 (CTAs) or 8–12px (sheet primaries, form rows); min-height 36–44px; 600–700` (804-815, 2322-2330, 3346-3364, 5878-5881, 6125-6137, 7312-7320, 8366-8369).
- Secondary / ghost: `border 1px solid glass-border; background rgba(255,255,255,.04–.065); color ink; radius 8–12px or 999` (1057-1071, 3993-3996, 5857-5870, 6427-6436, 8162-8173). Pressed `:active` → `rgba(255,255,255,.12)` (8175-8177).
- Icon button: `38–40px square; border 1px solid border-soft/glass; radius 10–11px; background --av-surface / rgba(255,255,255,.04)` (219-234, 407-420, 5797-5808, 7052-7063); transparent-border variant in chat header (4450-4472); disabled `opacity .4–.42; cursor not-allowed` (4474-4478, 5810-5813).
- Accent-filled: like/send/jump/segment-active `background accent; color #1a0e0a` (2843-2854, 4142-4146, 5337-5357).
- Danger/exit: topbar exit red (263-273); destructive rows `color #ffb6b6` (3001-3003); confirm danger `rgba(214,70,70,.24)` + `#ffd3cf` (3028-3031); sheet `.is-danger` (5872-5876); composer sheet danger (3998-4002).
- Disabled generic: `opacity .32–.55; pointer-events none` (2856-2859, 2996-2999, 3278-3281, 3366-3369, 3596-3599, 3893-3896).
- Focus-visible: `outline 2px solid rgba(217,111,104,.56); outline-offset 2px` on cards/rows (559-562, 1162-1166, 4249-4253) or `2px solid var(--av-bone)` on viewer/sheet/profile controls (2013-2016, 3193-3199, 6370-6380); `2px solid var(--av-accent)` on float buttons (1930-1933).

### 3.8 Bottom sheet (`css:2332-2441`, `AestheticBottomSheet.jsx`)
Layer `position fixed; inset 0; z calc(60 + stack); flex column justify-end; pointer-events none` → `auto` only on the top layer (2343-2354). Scrim `<button>` `background rgba(2,2,3,.82); blur 2px; opacity 0 → 1 over 180ms ease` (2355-2371, 2389-2397). Card `max-height min(85dvh, calc(100dvh - safe-top - 14px)); padding 4px 16px calc(safe-bottom + 16px); background linear-gradient(180deg, rgba(12,12,14,.995), rgba(4,4,5,.995)); border-top 1px solid glass-border; radius 18px 18px 0 0; shadow 0 -22px 48px rgba(0,0,0,.52); transform translate3d(0,100%,0) → 0 over 220ms cubic-bezier(.32,.72,0,1); closing 180ms` (2372-2401). Grip `42×4 pill rgba(255,255,255,.22); padding 8px 0 6px; touch-action none; cursor grab` (2406-2424). Body `flex 1; overflow-y auto; gap 10px` (2425-2434). While any sheet is open the runtime root gets `data-av-sheet-open` and `.av-phone-content` is frozen `overflow hidden !important; touch-action none` (2435-2441); siblings of the portal are made `inert` + `aria-hidden` (`AestheticBottomSheet.jsx:62-109`). Content skins: `.av-phone-sheet__card` (h3 1.22rem italic; buttons 42px / radius 10 / glass; `.is-danger`; `__primary` bone) (5836-5893, 5910-5933), `.av-phone-composer__sheetBody`, `.av-phone-chat-sheet__card`, `.av-phone-postFocus__sheet*`.

### 3.9 Full-screen route layers
- Generic (`css:5728-5822`): `position fixed; inset 0; z 50; grid auto 1fr; height 100dvh; background linear-gradient(180deg, rgba(8,8,10,.96), rgba(0,0,0,.98)), --av-bg; overflow hidden`. Bar `min-height calc(50px + safe-top); padding safe-top 12px 0; grid 42px 1fr 42px; background #050507; border-bottom glass; blur 18px/140%`; centered italic display title; icon buttons `40×40 radius 10 glass`; `--gold` variant; `--profileBack` is a left-aligned circle (5815-5822). Bodies scroll internally with `padding 16px 16px calc(safe-bottom + 18px)` (6925-6935).
- Post Focus (`css:1781-1797`): `fixed; inset 0; z 50; background --av-bg; overflow-y auto; scroll-behavior smooth; animation av-phone-route-rise 320ms`; `[data-viewer-open="true"]` → `#000`. Hero `height clamp(430px, 58dvh, 620px); background linear-gradient(180deg, rgba(0,0,0,.2), rgba(0,0,0,.6)), --av-panel-strong` (1810-1818). Drawer `padding 12px 16px calc(86px + 20px); background linear-gradient(180deg, rgba(12,12,14,.94), rgba(8,8,10,.98)); border-top glass` with a `44×4` grip (2019-2047).
- Composer (`css:3226-3236`): `fixed; inset 0; z 50; grid auto auto 1fr auto; background --av-bg; overflow hidden`, glass header and toolbar.
- Chat detail (`css:4413-4435`): `fixed; inset 0; z 50; flex column; background --av-bg`; only `__list` grows.
- Profile stack layer (`css:5945-5959`): `.av-phone-profile--layer` scrolls internally, bar sticky at `top -14px; z 21; margin -14px -16px 0`.
- Profile post viewer (`css:6585-6599`): `absolute; inset 0; z 52; grid auto 1fr; animation av-phone-route-rise 220ms cubic-bezier(.32,.72,0,1)`.

### 3.10 Scrims, viewers, lightboxes
- Immersive viewer (`css:3035-3199`): `fixed; inset 0; z 55; background #000; grid 1fr auto; touch-action pinch-zoom; animation av-phone-viewer-in 180ms ease-out` / `-out 180ms ease-in`. Close `38×38` circle `rgba(0,0,0,.55)` border `rgba(255,255,255,.18)` at `top calc(12px + safe-top); right 12px`. Strip `scroll-snap-type x mandatory`; slides `object-fit contain`. Controls bar `grid 44px 1fr 44px; padding 12px 18px calc(safe-bottom + 14px); background rgba(0,0,0,.65)`; `44px` circle buttons `rgba(255,255,255,.06)`; dots `7px` → accent + `scale(1.22)`.
- Chat lightbox (`css:5365-5406`): `fixed; inset 0; z 60; grid place-items center; padding 16px; background rgba(0,0,0,.92); blur 3px`; image `object-fit contain; radius 6px`; back button `42×42; radius 12px; rgba(0,0,0,.42)`.
- Search overlay (`css:1106-1114`): `absolute; inset 0; z 4; background rgba(5,5,6,.96); blur 14px saturate(135%)`.

### 3.11 Toasts, inline alerts, notices
Toasts are `react-hot-toast` (`Feed.jsx:3`, `Activity.jsx:2`, `Tracker.jsx:3`) with no phone-specific styling. Inline alerts: ember notice `padding 11px 12px; border 1px solid rgba(217,111,104,.24); radius 8px; background rgba(217,111,104,.055); 0.78rem/1.4` (1040-1055); profile inline state `radius 9px; .26 border / .065 fill` (6443-6455); composer alert `radius 10px; ember .10/.32`, `--error` red `.10/.42`, `--review` neutral glass (3371-3397); chat status banner / send error red `.18` with `#ffe3d8` (4587-4599, 5410-5433); inbox error (4148-4172); refreshing pills `min-height 28–30px; radius 999; rgba(255,255,255,.035); 0.72rem mute` (758-767, 5776-5785, 7041-7050, 7153-7163).

### 3.12 Skeletons and loading
Shimmer: `linear-gradient(110deg, rgba(255,255,255,.04), rgba(217,111,104,.10), rgba(255,255,255,.04)); background-size 220% 100%; animation av-phone-shimmer 1.2s ease-in-out infinite` on feed/result/trending/style skeletons (541-557, 733-756, 1552-1558); heights alternate 180/136/220px (feed) and 140/184/120px (results). Phase-6 skeletons are static gradients `min-height 74px; radius 8px; linear-gradient(90deg, .04, .09, .04)` (6911-6921) in a `grid gap 10px; padding 16px` (7356-7362). Spinners: `av-spin 1.4s linear` (4077-4083, 4106-4108) and `.is-spinning av-phone-spin 900ms linear` (5824-5830).

### 3.13 Empty and error states
`.av-phone-state` (`css:773-821`): `flex column; gap 10px; padding 22px 20px; border 1px solid --av-border; radius 14px; background --av-surface`; `h3` display italic→normal 1.32rem; `p` 0.86rem/1.46 mute; button bone pill 36px; `.is-inline` → `padding 14px` (769-771). `data-state="empty|error"` and `role="alert"` on errors (Feed.jsx:632-640). Dashed variants for "nothing here" inside lists: `border 1px dashed --av-border; radius 8–14px; background rgba(255,255,255,.025–.035)` (1138-1149, 1270-1285, 1560-1571, 2286-2294, 2619-2629, 2942-2948, 4185-4200). Broken media (1856-1888): centered display-italic label + 0.78rem explanation, `max-width 240px`. Private profile shares the empty box (6392-6407). Locked tracker (8015-8057): gold lock glyph `46px` circle, display italic 1.1rem, `max-width 30ch` copy.

### 3.14 Surface-specific declarations (exact)

**Profile hero and identity** (`css:5961-6160`): hero `width calc(100% + 32px); height 148px; margin -16px -16px 0; border-top/bottom 1px solid glass-border; background linear-gradient(135deg, rgba(217,111,104,.08), transparent 38%), linear-gradient(315deg, rgba(255,255,255,.055), rgba(255,255,255,.025)), --av-bg-soft`; image `filter saturate(1.05) contrast(1.04)`; texture overlay `linear-gradient(90deg, rgba(0,0,0,.34), transparent)` + `repeating-linear-gradient(0deg, rgba(255,255,255,.03) 0 1px, transparent 1px 7px)` (5987-5994). Identity grid `auto 1fr auto; margin-top -44px` so the `88px` avatar overlaps the hero (5996-6005). Vibe pill `padding 5px 8px; radius 999; border rgba(217,111,104,.28); background accent-soft; color accent; 0.72rem` (6053-6067); banner variant gold `rgba(8,8,10,.72)` fill, `rgba(214,181,106,.32)` border, `blur 12px`, anchored `right 14px; bottom 12px` (6069-6085). Own actions: bone `min-height 34px; radius 10px; 0.78rem` (6125-6137); other-profile actions two-up pills `min-height 38px; radius 999` with following → `rgba(255,255,255,.055)` fill (6118-6148). Stats two-column `gap 8px 18px` (6162-6167), numerals display `1.38rem/0.95` for follow counts, `1.1rem` otherwise (6203-6214). Quick rail `repeat(4, minmax(0,1fr)); gap 8px`; buttons `min-height 50px; radius 8px; border rgba(255,255,255,.075); background rgba(255,255,255,.022); 0.68rem` (6169-6176, 6230-6234, 6304-6313); tracker-change → gold border `.42` + fill `.07` (6239-6242). Sticky tabs `top -16px; z 22; padding 3px 8px; radius 0 0 10px 10px; background #050507; shadow 0 12px 24px rgba(0,0,0,.34)` (6327-6340).

**Inbox rows and bubbles** (`css:4229-4409, 4681-4796`): row `grid 52px minmax(0,1fr) auto; min-height 66px; padding 9px 12px; background --av-panel; border 1px solid glass-border; radius 12px`; unread → `border rgba(217,111,104,.6); background rgba(18,18,20,.94)`; pinned → gold border `.55` + `linear-gradient(180deg, rgba(18,18,20,.92), rgba(12,12,14,.96))`. Glyph `44×44; radius 10px; rgba(255,255,255,.05)`; pinned glyph gold on `rgba(214,181,106,.18)`. Avatar `52px` circle, online dot `9px #6fd28e` ringed, group glyph `16px` ember-bordered circle. Badge `min-width 20px; height 20px; accent; 0.7rem 700`. Bubble `padding 9px 11px; border 1px solid border-soft; radius 18px 18px 18px 6px; background rgba(255,255,255,.075); shadow 0 10px 26px rgba(0,0,0,.18); 0.92rem/1.4`; self → `radius 18px 18px 6px 18px; background --av-bone; color #17100d; border rgba(239,230,216,.16)`; body `max-width min(80%, 340px)`. Reply affordance `0.68rem` at `opacity .45` → accent on hover/active (5078-5109); quote chip `radius 12px; rgba(255,255,255,.05); 3px accent bar` (5199-5222); day label `padding 4px 10px; radius 999; rgba(255,255,255,.045); 0.68rem` (4670-4679).

**Activity rows** (`css:7191-7354`): row `grid 6px 44px 1fr auto; min-height 64px; padding 10px 16px; border-top 1px solid rgba(255,255,255,.075); background rgba(255,255,255,.018); radius 0` (edge-to-edge list, the only non-card list in the phone); unread dot `6px` accent; selected → `border rgba(217,111,104,.52); background rgba(217,111,104,.12)`; thumb `44px` circle display-italic initial; select ring `24px` circle glass border. Group header `0 16px 8px; 0.68rem; rgba(245,242,236,.72)`, not uppercase. Request buttons bone `min-height 32px; radius 8px; 0.72rem`, second button glass. Selection bar `grid 1fr repeat(3, auto); padding 10px 10px calc(safe + 10px); background --av-glass; border-top glass`.

**Tracker** (`css:7372-8057`): hero gold card (see §3.4); meters `7px` tracks `rgba(255,255,255,.08)` with gold fill, `radius 999` (7438-7450, 7710-7722); taste chips `padding 7px 9px; radius 999; border rgba(214,181,106,.26); background rgba(0,0,0,.22); color bone; 0.76rem` in a gold-tinted box `rgba(214,181,106,.055)` (7485-7513); sticky tabs `radius 12px; background --av-glass; blur 12px; padding 4px` with bone-active `radius 9px` tabs (7517-7555); signal tiles `padding 12px 10px; radius 10px; rgba(255,255,255,.035)` (7623-7631); rep images 3-up squares `radius 9px; gap 6px` (7659-7670); relationship strip gold `.22` border / `.06` fill `radius 12px` (7679-7686); thumbs `124px` wide 3/4 `radius 11px` with bottom gradient overlay `transparent → rgba(0,0,0,.78)` and `padding 18px 8px 8px` (7769-7827); person rows `padding 10px; radius 11px; 44px` circle avatar (7849-7919); timeline nodes `116px; padding 11px; radius 10px`, active → gold border + `rgba(214,181,106,.1)`, ready dot gold `8px` (7935-7961); node detail two-up `radius 9px` (7985-8013); locked panel `padding 40px 26px; radius 12px; --av-card` with `46px` gold lock circle (8016-8036).

**Settings** (`css:8061-8369`): horizontal tab strip `grid-auto-columns max-content; overflow-x auto; padding 0 13px; min-width 72px` (8074-8098); rows `display grid; gap 7px; padding 12px; radius 8px; border glass; background rgba(255,255,255,.04)` (8113-8122); toggle/action rows `grid 1fr auto` (8142-8160); inputs `rgba(0,0,0,.28)` fill (8129-8140); action button pill `min-width 84px; padding 9px 14px; rgba(255,255,255,.06); 14px` with `:active .12` (8162-8177); media preview `grid 1fr auto` with `122px` banner (radius 8) and `82px` avatar (radius 18), floating labels `rgba(0,0,0,.58); radius 9px; 0.72rem` (8267-8327); dirty bar `grid 1fr auto auto; padding 10px 10px calc(safe + 10px); --av-glass; border-top glass`, last button bone (8337-8369).

**Composer tiles and toolbar** (`css:3458-3910`): stage strip horizontal `gap 10px`; empty tile `height 200px; radius 14px; border 1px dashed rgba(255,224,200,.22); background rgba(255,255,255,.025)` (3500-3515); tile `138×184; radius 12px; border glass; rgba(255,255,255,.04)`, active → `outline 2px solid accent; outline-offset -2px` (3536-3551); cover badge bone pill `10px 600 uppercase ls .08em` (3561-3574); tile actions 4-up `28px; radius 8px` (3576-3599); add tile `64×184 dashed` (3601-3617); caption textarea `min-height 96px; padding 12px 14px; radius 12px; 16px` focus `outline 1px solid accent` (3641-3657); tag add button ember `rgba(217,111,104,.12)` / border `.34` / text accent (3715-3730); tag chips `padding 5px 10px 5px 12px; radius 999; rgba(255,255,255,.05); 12px` and dashed suggestions (3742-3768); row buttons `grid 26px 1fr auto; padding 13px 14px; radius 12px` with accent icon (3776-3824); toolbar `grid repeat(4, minmax(0,1fr)); padding 10px 18px calc(safe + 14px); --av-glass; blur 18px/140%`, tool buttons `min-height 44px; radius 10px; 11px`, pressed → ember `.12` fill / `.32` border / accent text (3854-3902).

---

## 4. Component inventory

Shared conventions: every surface emits intents through `useVerse().emitIntent({ type, from, payload, meta })` and reads `useVerseRuntime()` for `verseId`/`verseType`; every request goes through `axios.jsx` with `{ verseType, verseId }`; media is resolved via `safeUrl`/`resolveMediaUrl` against `VITE_API_BASE_URL` (`aestheticPhoneUtils.js:8-24`, `Feed.jsx:20-29`).

### 4.1 Shell, Topbar, Tab bar, Bottom sheet

| Element | Classes / data | Notes | Source |
|---|---|---|---|
| Shell root | `.av-phone-shell[data-role=phone-shell][data-active-tab][data-keyboard-open][data-post-focus-open][data-composer-open][data-messages-detail-open][data-phase6-fullroute-open][data-route-phase=idle\|enter][data-route-direction=forward\|back]` | `grid auto 1fr auto; height 100dvh; isolation isolate` | shell:578-589; css:151-166 |
| Topbar | `.av-phone-topbar[data-role=topbar][data-active-tab]` + `aria-hidden`/`inert` while a layer covers it; `__title-slot`, `__eyebrow`, `__title` (H1), `__actions`, `__icon-btn[data-slot=search\|activity\|exit]`, `__icon-btn--exit`, `__badge` | titles per tab: Feed/Explore/Compose/Messages/You/Activity; exit emits `EXIT_VERSE` | Topbar.jsx:15-22, 35-39, 42-100 |
| Content | `main.av-phone-content[data-role=phone-content][data-tab][data-post-focus-open][data-composer-open]` + `aria-hidden`/`inert` when covered; child `.av-phone-routePane[data-role=phone-tab-pane][data-tab]` keyed by tab | single scroll container; `onAnimationEnd` ends route motion | shell:598-617 |
| Tab bar | `nav.av-phone-tabbar[data-role=tabbar][data-hidden]` + `inert`; `ul.__list[role=tablist]`; `li.__item(.--elevated)(.is-active)`; `button.__btn[role=tab][data-tab][data-elevated]`; `.__icon`, `.__label` | tabs feed / explore / compose (elevated) / messages / you; Arrow/Home/End keyboard roving; only the active tab is tabbable | TabBar.jsx:18-24, 31-45, 48-96 |
| Hide rule | `hidden = keyboardOpen \|\| postFocusOpen \|\| composerOpen \|\| messagesDetailOpen \|\| phase6FullRouteOpen` | keyboardOpen = `--mobile-keyboard-inset > 80px` | shell:289-321, 575 |
| Bottom sheet | `.av-sheet[data-role][data-av-sheet-surface][data-av-sheet-owner=aesthetic-phone-runtime][data-state=opening\|open\|closing][data-top-layer][role=dialog\|alertdialog][aria-modal]`; `button.av-sheet__backdrop[data-role=sheet-backdrop]`; `.av-sheet__card[data-role=sheet-body][data-av-sheet-card][data-dragging]`; `.av-sheet__grip[data-role=sheet-grip]`; `.av-sheet__body` | portaled to the runtime root; module stack gives Escape/Tab/backdrop to the top sheet only (capture phase); grip drag closes when `dy > 90px` or velocity `> 0.55 px/ms`; exit retained 180ms (0 under reduced motion); `useBodyScrollLock(present)` | BottomSheet.jsx:5, 18-60, 129-157, 161-191, 240-301, 309-365 |

Shell handlers: `handleSelect(tab)` clears all layer slices, sets `phoneTab`, `navigate(/verse/<name>/<path>, { replace: true })` (shell:323-355; "tab switches do not stack"); `compose` is rerouted to `emitIntent(OPEN_POST_MODAL {mode:"create"})` (329-340); search → explore with `phoneSearchFocus` (357-359); bell → activity with `phoneReturnTab` (363-365); `openYouScreen(screen, {boardId, readOnly, subAccId, section})` pushes `/boards|/tracker|/settings` (439-455); `closeYouScreen` replaces to `/profile` (457-466); `closeProfileStack` strips `phoneProfileStack` with a state-only replace (487-494); unread count via `GET /verses/activity/unread-count` re-fetched on `activityUnreadNonce` (417-437). Scroll resets to top on tab change unless a feed scroll restore is pending (397-408).

### 4.2 Feed (`AestheticPhoneFeed.jsx`)

| Item | Detail | Source |
|---|---|---|
| Root | `section.av-phone-feed(.is-compact)[data-role=phone-feed][data-hide-mode]` | Feed.jsx:559-564 |
| Header | `.av-phone-feed__header` → `__titleGroup` (`p.__kicker` "A visual edit shaped by your taste", `h2` "For you"), `__headerActions` with two `__iconBtn(.is-active)[aria-pressed]` (EyeOff = hide mode, Columns2 = compact) | 565-592 |
| Context chips | `.av-phone-feed__chips[data-role=feed-context-chips]`: `.av-phone-chip.av-phone-chip--vibe[data-chip-kind=vibe]` (span "vibe", `b` id, X button → `SET_AESTHETIC_FILTER {aestheticId:null}`), `.av-phone-chip--search[data-chip-kind=search]` with inline tone vars (X → `CLEAR_FEED_SEED`), else `button.av-phone-feed__exploreHint` "Find a vibe" → `onOpenExplore` | 594-623, 395-413, 147-202 |
| States | skeleton (`.av-phone-feed-skeleton(.is-compact)[data-role=feed-skeleton]`, 6 or 2 spans); refreshing pill `role=status`; error `.av-phone-state(.is-inline)[data-state=error][role=alert]` with Retry; empty `[data-state=empty]` with `button.av-phone-state__cta[data-role=feed-empty-cta]` "Open Explore"; `loadingMore` appends a compact skeleton | 625-657, 676, 681-689 |
| Card | `article.av-phone-card.av-phone-card--{0..3}(.is-hide-mode)[data-role=feed-card][data-feed-entity-id][data-feed-entity-kind=post\|seed_asset]` → `.__media` (`ProtectedVideo muted loop playsInline preload=metadata` or `img loading=lazy`), `button.__openSurface` (full-bleed tap target, aria-label open/hide), `.__top` (`button.__author.is-link[data-role=feed-card-author-link]` or `span.__author`; `span.__board`), `.__stats.__stats--top` (like `button(.is-liked)` Heart 15 filled when liked + count; comment count with sr-only label), `p.__caption > span.__captionText`, `span.__hide` "Hide" in hide mode | 691-764 |
| Aspect | `--0` 4/5, `--1` 1/1, `--2` 3/4, `--3` 5/7 by index%4; `.is-compact` forces 1/1 | css:597-615 |
| Handlers | open → records `feedScrollTop` from the shell scroller, emits `OPEN_POST_FOCUS {postId, verseType, post, feedScrollTop}` then best-effort `POST /verses/feed/event {eventType:"open"}` (or `/verses/feed/seed-event {assetId}`); hide → optimistic + `eventType:"hide"` (rollback + toast on failure); like → optimistic, `POST /verses/posts/:id/like` reconciles `liked`/`like_count` (seed assets only emit a like event); author → `OPEN_PROFILE_EXPANDED {subAccId, tab:"posts"}`; views → IntersectionObserver `threshold .45` → `eventType:"view"` once per entity | 444-556, 358-393 |
| Data | `GET /verses/feed {verseId, verseType, mode:"media", limit:24, cursor, aestheticId, lane, excludeIds, seedId/seedKind/seedText/seedTags}` → `{items, nextCursor}`; infinite scroll when `< 720px` from bottom of `.av-phone-content`; request de-dup via sequence + AbortController; scroll restore from `routeState.phoneFeedScrollRestore` via rAF | 250-315, 322-356 |

### 4.3 Explore / Search (`AestheticPhoneExplore.jsx`, 1032 lines)

Props: `searchFocus` (one-shot from `routeState.phoneSearchFocus`, shell:518), `onReturnToFeed({feedSeed, aestheticFilter})` (Explore.jsx:168, 412, 458, 559, 588). Nothing is written to the URL; query/segment/overlay are component state, cross-surface state rides `routeState` (`feedSeed`, `aestheticFilter`, `phoneTab:"feed"`, `phoneSearchFocus`) (405-411, 553-557, 581-587).

| Block | Classes / data | Notes | Source |
|---|---|---|---|
| Root | `section.av-phone-explore[data-role=phone-explore][data-search-open]` | grid `auto minmax(0,1fr)` (css:844-854) | 596-600 |
| Sticky controls | `.av-phone-explore__sticky[data-role=explore-sticky-controls]` → `form.av-phone-search[data-role=phone-search-form]` (Search 17, `input[aria-label="Search aesthetics"]`, `button.av-phone-search__clear` X 15 when open) + `.av-phone-segments[role=tablist]` with `button#av-phone-search-tab-content|users(.is-active)[role=tab][data-segment]` | leading `@` auto-switches to Users; ArrowLeft/Right toggles | 601-701, 614-625, 647-661 |
| Landing scroll | `.av-phone-explore__body > .av-phone-explore__scroll[data-role=explore-card-scroll]` (`aria-hidden` + `inert` while overlay open) | contains compact history, discovery notice, discovery grid, trending rail, style rail | 705-776 |
| Discovery grid | `section.av-phone-discovery[data-role=aesthetic-discovery-grid]` → `.av-phone-section-head` (Sparkles 15 "Aesthetic discovery", `em` "Refreshing") + `.av-phone-discovery__grid` of `button.av-phone-discovery-card.--{0..5}(.is-active)[aria-pressed]` (img + span title) or `.av-phone-discovery__empty` | active = `routeState.aestheticFilter === item.id` | 733-759 |
| Trending rail | `section.av-phone-exploreRail[data-role=trending-tags][data-section=mobile-trending-posts]` → head + `.av-phone-exploreRail__scroller` of `button.av-phone-trending-card.--{0..3}[data-role=mobile-trending-post][data-has-image]` (img, `__shade`, `__copy` b title + em Heart/MessageCircle counts), 4 `--skeleton` spans while loading, `.av-phone-exploreRail__empty` | editorial seeds render `disabled` | 941-990 |
| Style rail | `section.av-phone-exploreRail[data-role=mobile-discover-new-aesthetics]` → `.av-phone-styleRail` of `button.av-phone-style-card.--{0..3}[data-has-image]` (img, shade, copy b + em) | hidden when `verseSettings.discovery.showEmergentStyles === false`; heading flips to "Discover aesthetics" on taste-row fallback | 769-776, 993-1029 |
| Search overlay | `.av-phone-search-overlay[data-role=search-results-overlay][data-mode=content\|users][role=region]` → `#av-phone-search-results-panel.av-phone-search-results[role=tabpanel]` | open when history focused or query non-empty (203) | 779-793 |
| Content results | `.av-phone-search-results__head` ("Content search", em "Searching"); history list or `__empty` "Type to search…"; `.av-phone-result-grid[data-role=content-results]` of `button.av-phone-result-card[data-role=search-result-post]` (img or placeholder span), 6 `--skeleton` spans; `__error[role=alert]` + Try again; `p.__error` submit error | live results from `/verses/feed seedKind:"search"` ≥ 2 chars, 260ms debounce | 794-849, 330-364 |
| User results | `.av-phone-user-results[data-role=user-results]` of `button.av-phone-user-row[data-role=search-result-user]` (`__avatar` img or UserRound 18; b name, em @handle); `__empty` copy variants; `__error` | ≥ 1 char after `@`, 220ms debounce | 852-886, 300-327 |
| History | `section.av-phone-search-history(.is-compact)[data-role=search-history]` → `__head` (History 14, em Loading), `__state[role=status]`, `__list > __row > button.__query` + `button.__remove` (Trash2 13) | compact 5 rows on landing, 12 in panel; gated by `discovery.saveSearchHistory` | 896-936, 204, 712, 801 |

Intents: `SET_FEED_SEED {seed}` (submit, history pick, style card; meta `phone_search_submit` / `phone_search_history` / `phone_discover_new_aesthetic`), `SET_AESTHETIC_FILTER {aestheticId}` (discovery card), `OPEN_POST_FOCUS {postId, verseType, verseId, post}` (trending / result card), `OPEN_USER_OVERLAY {subAccId, verseType}` (user row) (399-404, 452-457, 487-497, 506-511, 546-551, 575-580). Escape closes the overlay (471-480); clear X resets everything (461-469).

Data: `GET /verses/search/history {limit:20}`, `GET /verses/aesthetic/discovery {limit:12}`, `GET /verses/aesthetics/explore {limitTrending:12, limitEmergent:8}` → `trending[]`, `emergent[]`, `tasteRow[]`, `GET /verses/users/search {q, limit:10|6}`, `GET /verses/feed {mode:"media", limit:8, seedKind:"search", seedText}`, `POST /verses/search/submit {query}` → `seed {kind,title,seedId,seedText,seedTags,seedVec}`, `DELETE /verses/search/history/:id` (229-235, 256-257, 310-313, 340-350, 373-393, 428-430). Hard caps, no pagination: discovery 12, trending 10 shown, emergent 8, content 8, users 10, history 20.

### 4.4 Post Focus (`AestheticPhonePostFocus.jsx`, 2184 lines)

Props: `postId`, `verseType`, `initialPost` (PostFocus.jsx:340-350); mounted by the shell when the URL is `/feed/item?postId=` or `routeState.postFocus` is set (shell:148-170, 627-634). Sub-components: `ImmersiveMediaViewer` (1356), `CommentsSheet` (1600), `SaveSheet` (1830), `PostActionsSheet` (1997), `BreakdownSheet` (2104), all sheets through a `BottomSheet` wrapper → `AestheticBottomSheet` with `cardClassName="av-phone-postFocus__sheet"`, `bodyScroll={false}` (2083-2101).

| Block | Classes / data | States | Source |
|---|---|---|---|
| Root | `section.av-phone-postFocus[data-role=phone-post-focus][data-loading][data-keyboard-open][data-viewer-open][data-active-sheet=none\|comments\|save\|actions\|breakdown][data-post-id]` | keyboard from `--mobile-keyboard-inset > 80` (509-523); swipe-home on root (543-582) | 900-911 |
| Hero | `.av-phone-postFocus__hero[data-role=post-focus-hero]` (`aria-hidden`+`inert` while viewer) → `.__gallery[data-role=post-focus-gallery][data-count]` scroll-snap strip of `button.__slide[data-role=post-focus-slide][data-active]` (`ProtectedVideo muted loop playsInline preload=metadata` or `img alt={caption} loading=lazy`); `.__slide.is-broken[data-state=broken-media] > .__brokenMedia` (Star, "Media unavailable", em) | requested/observed index model with `scroll`/`scrollend` settle (610-674) | 913-958 |
| Floating controls | `button.__floatBtn.--back[data-role=post-focus-back]`, `.--notes[data-role=post-focus-breakdown]`, `.--more[data-role=post-focus-more]`; `button.__expandBtn[data-role=post-focus-expand]`; `.__galleryNav[data-role=gallery-nav]` → `__galleryArrow` ×2 (disabled at ends) + `.__galleryDots[data-role=gallery-dots] > button.__galleryDot(.is-active)[aria-current]` | nav only when > 1 media | 962-1035 |
| Drawer | `.av-phone-postFocus__drawer[data-role=post-focus-drawer]` → `__drawerGrip`; `__loader` "Loading…" / `__errorState` (h3, p, "Return to feed"); `__authorRow[data-role=post-focus-author]` (`button.__authorAvatar.is-link` or div; `__authorMeta` → `button.__authorName.is-link` or span, `__authorHandle`); `p.__caption`; `.__actionBar[data-role=post-focus-actions]` → `button.__action[data-action=like\|comment\|share\|save](.is-on)[aria-pressed]` or `a[data-action=source]` for seed assets; `.__vibeTags > button.__vibeTag`; `section.__related(.has-results\|.is-empty)` → header "More like this", `__relatedStrip > __relatedMasonry > button.__relatedCard.--{0..3}[data-related-id]`, `__relatedEmpty` | seed assets hide comment/save and show Source; owner = `verseSubaccountId === runtime.subaccountId` (875-889) | 1041-1238 |
| Immersive viewer | `.av-phone-postFocus__viewer[data-role=immersive-viewer][data-state=open\|closing][role=dialog][aria-modal]` → `button.__viewerClose`; `.__viewerStrip > .__viewerSlide` (`ProtectedVideo controls playsInline autoPlay={active}` / `img draggable=false`); `.__viewerControls` (Prev/Next 44px, `__viewerPosition` counter `n/N` + `__viewerDots[role=group]`) | focus enters close, Tab trapped, restored on unmount; ArrowLeft/Right; Escape; 180ms exit retained; **no pinch, double-tap, swipe-down or backdrop dismissal** (CSS allows `pinch-zoom` only) | 1356-1598 |
| Comments sheet | `dataRole=comments-sheet`; `header.__sheetHeader > span.__sheetTitle + button.__sheetClose`; `.__commentList[data-role=comments-list][data-state=loading\|empty\|loaded]` → `__commentHint`, `__commentError` + Retry, `ul.__commentRows > li.__commentRow` (`__commentAvatar`, `__commentBody` → `__commentName` (+ em handle, `i.__commentOwnerBadge` "author"), `form.__commentEdit` or `__commentText` (+ em "(edited)"), `__commentManage` Edit / Keep + `.is-danger` Remove); `form.__commentCompose[data-role=comments-compose]` (input `maxLength` 2000, send button) | optimistic temp row `tmp_<ts>`; `onCountDelta` ±1 | 1600-1826 |
| Save sheet | `dataRole=save-sheet`; `.__boardList[data-role=save-list][data-state]` → `ul.__boardRows > li.__boardRow > button.__boardBtn(.is-saved)[data-saved][data-board-id]` (`__boardStar`, `__boardName` (Lock if private, b, em "N items"), `__boardSavedTag` "Save/Saved/…"); `__saveEmpty` | busy row disables the rest | 1830-1993 |
| Actions sheet | `dataRole=actions-sheet`; `ul.__actionList[data-role=actions-list] > li > button[data-action=share\|copy-link\|save-shortcut\|hide\|report\|owner-edit\|owner-delete]`; `.__deleteConfirm[data-action=owner-delete-confirm]` (Keep / `.is-danger` Remove) | report hidden for owner/seed; edit+delete owner-only | 1997-2079 |
| Breakdown sheet | `dataRole=breakdown-sheet`; header with `span.__breakBadge[data-clip=on\|off]` Sparkles "Insight"; `.__breakScroll[data-role=breakdown-body]` → `__breakLede` (strong, p), `section.__breakSection[data-role=breakdown-motifs\|matches\|suggestions]` (h4, `__breakChips > __breakChip`, `ul.__breakMatches > li` (`__breakMatchTop` label + `__breakMatchPct`, `__breakMatchReason`) or `__breakEmpty`, `ul.__breakTips`), `p.__breakFoot` | view model `buildBreakdownView` (159-218) | 2104-2182 |

Handlers and intents (all `from: "AestheticPhonePostFocus"`): back / "Return to feed" → `CLOSE_POST_FOCUS` (891); Escape closes sheet → viewer → post (531-541, 584-591); right-swipe `dx ≥ 86, |dy| ≤ 72, ≤ 700ms` → `CLOSE_POST_FOCUS {forcePhoneTab:"explore", ignorePFReturnTo:true}` (543-582); slide tap / expand → viewer; like → optimistic `POST /verses/posts/:id/like` (seed assets like-only via seed-event) (689-736); share → `SHARE_POST {postId, post, verseType}` (738); author → `OPEN_PROFILE_EXPANDED {subAccId, tab:"posts"}` (749); related → `OPEN_POST_FOCUS {postId, verseType, post}` meta `phone_post_focus_related` (758); hashtag → `SET_FEED_SEED {seed:{kind:"search", title:"#tag", seedTags:[tag]}}` then `CLOSE_POST_FOCUS {forcePhoneTab:"feed", ignorePFReturnTo:true}` (848); hide → feed/seed `eventType:"hide"` then close (772); copy link → clipboard, no toast (817); report → `OPEN_REPORT_TARGET_SHEET {target_type:"post", post_id, contextLabel}` (828); edit → `OPEN_POST_MODAL {mode:"edit", postId, verseType}` (1327-1344); delete → `DELETE /verses/aesthetic/posts/:id` then `POST_CREATED {postId, mode:"delete"}` (798-811); save toggle → `BOARD_CONTENT_UPDATED {source:"phone_save_sheet"}` + `routeState.boardMutationNonce` (1297-1303).

Data: `GET /verses/feed/item {postId, relatedLimit:12}` → `post`, `related[]`, `breakdown` (441-467); `POST /verses/feed/event` / `/seed-event` view-once (480-504); comments `GET|POST /verses/posts/:id/comments {limit:200}`, `PATCH|DELETE …/comments/:commentId` (1617-1687); boards `GET /verses/boards {previewPerBoard:0, limit:80}`, `GET /verses/boards/my-saves {postId}` → `boardIds[]`, `POST /verses/boards/:boardId/items {postId}`, `DELETE /verses/boards/:boardId/items/:postId` (1843-1893). Not present: caption truncation/expand, media pending/review/refused badges, post-level private state.

### 4.5 Composer (`AestheticPhoneComposer.jsx`, 1242 lines)

Props: `verseName` only (Composer.jsx:164). Full-screen route at `/compose[?postId=]`; mode derived from `routeState.composerPostId`, `location.search` or a mount-time snapshot of `window.location.search` (181-206). Close = `goBackToFeed` (500-512): clears the composer slice, discards the durable draft, `navigate(.../feed, {replace:true})`. Draft fields persist across reloads via `useDurableFields("aesthetic:1:{verseId}:{postId|'new'}")` (209-213). Constants: `MAX_FILES 10`, `CAPTION_MAX 2200`, vibe tags cap 24, `VISIBILITY_OPTIONS` public/followers/private, 8 `VIBE_SUGGESTIONS` (60-81).

| Block | Classes / data | Notes | Source |
|---|---|---|---|
| Root | `section.av-phone-composer[data-role=phone-composer][data-mode=create\|edit][data-state=uploading\|in-review\|error\|edit-loading\|edit-error\|ready][role=dialog][aria-modal]` | state priority in that order (729-741); right-swipe on chrome closes (684-720) | 725-747 |
| Header | `.av-phone-composer__header[data-role=composer-header]` → `button.__iconBtn[data-role=composer-close]` (ArrowLeft 20, disabled while uploading); `.__headerMeta` → `span.__eyebrow[data-role=composer-context]` "posting to ✦ Aesthetics Verse", `span.__author` (`__authorAvatar` img/`__authorInitial`, `__authorName` @user); `button.__publish[data-role=composer-publish]` "Post" / "Save" / "{pct}%" | `canPost` = not uploading/in review/refused-unchanged/edit-loading and (media or caption) (396-404) | 748-786 |
| Alerts | `.__alert.--error[role=alert][data-role=composer-edit-error]` (Retry, Back); `.__alert.--review[role=status][data-role=composer-edit-review]` (notice + "Done"); `.__alert.--error[data-role=composer-upload-error]` (Retry hidden when refused); `.__progress[role=progressbar][aria-valuenow]` → `__progressBar` width + `__progressLabel` | HELD → in-review, REFUSED (422 `content_refused`) → refused fingerprint (622-642, `main/contracts/editOutcome.js`) | 789-840 |
| Media stage | `section.__stage[data-role=media-stage]` → `__stageHeader` (`__stageTitle` "Media", `__stageHint[data-role=media-count]` "n/10"); `.__stageStrip[data-role=media-strip][data-empty]` → `button.__emptyTile[data-role=media-empty-add]` (ImageIcon 20, `__emptyTileTitle` "Add media", `__emptyTileHint`) or `article.__tile[data-role=media-tile][data-media-id][data-cover][data-existing]` (`button.__tileSurface[data-active]` with `ProtectedVideo muted playsInline` / img + `span.__tileBadge` "Cover"; `.__tileActions` cover / ‹ / › / remove); `button.__addTile[data-role=media-add-more]` (Plus 18) until cap; hidden `NativeFileInput.__nativeFile accept="image/*,video/*" multiple` | first visible item auto-cover; removed existing media become tombstones `status:"removed"` (442-453) | 851-974 |
| Caption | `section.__caption[data-role=caption-section]` → `label.__captionLabel`, `textarea#av-phone-composer-caption.__captionInput[data-role=composer-caption]` rows 4, `.__captionMeta` (`[data-role=caption-counter]` "n/2200", `[data-role=caption-hashtag-count]` Hash 12 + n) | hashtags parsed `#[\p{L}\p{N}_]+` (92) | 977-998 |
| Vibe tags | `section.__tags[data-role=vibe-section]` → `.__rowTitle` + `__rowHint` "n/24"; `.__tagInputRow` (`input.__tagInput[data-role=vibe-input]`, `button.__tagAdd`); `ul.__tagList > li > button.__tagChip[data-role=vibe-chip]` (X 11); `ul.__tagSuggest` "+ tag" when empty | Enter / comma adds (1013-1019) | 1001-1067 |
| Rows | `section.__row[data-role=visibility-row] > button.__rowBtn[data-role=visibility-toggle]` (`__rowIcon` Eye, `__rowText` → `__rowLabel` + `__rowValue[data-role=visibility-value]`, `__rowChevron`); `[data-role=cw-row] > button.__rowBtn[data-role=content-warning-toggle][aria-pressed]` (ShieldAlert, value "Marked NSFW"/"Off", `span.__switch[data-on] > span`) | | 1071-1120 |
| Toolbar | `footer.__toolbar[data-role=composer-toolbar]` → `button.__toolBtn[data-role=toolbar-add-media\|toolbar-camera\|toolbar-visibility\|toolbar-cw][aria-pressed]` with 18px icons + 11px labels | glass bar; `data-keyboard-open` trims its bottom padding (css:3904-3910) | 1125-1172 |
| Sheets | `AestheticBottomSheet dataRole=visibility-sheet bodyClassName=av-phone-composer__sheetBody` → `h3.__sheetTitle`, `ul.__sheetList > li > button.__sheetOption[data-role=visibility-option][data-value][data-selected]` (`__sheetOptionLabel`, `__sheetOptionHint`); `AestheticBottomSheet role=alertdialog dataRole=discard-sheet` → `__sheetTitle` "Discard this draft?", `p.__sheetCopy`, `.__sheetActions` (`__sheetBtn--ghost` Keep editing, `__sheetBtn--danger` Discard) | Escape closes discard → visibility → composer (666-682) | 1175-1239 |

Intents: only `POST_CREATED {postId, mode:"create"|"edit"}` meta `phone_composer` after a visible save or after "Done" on a held edit (516-523, 630-635); verseNav's phone branch handles the feed refresh and return. Data: `GET /verses/aesthetic/posts/get {postId}` → `post` (`caption|text`, `media[]`, `visibility`, `metadata.{vibeTags, contentWarning, primaryAesthetic}`) (264-315); `POST /verses/aesthetic/posts/create|update` multipart with a `meta` JSON part `{verseId, verseType, caption, primaryAesthetic, vibeTags, hashtags, visibility, contentWarning, allowComments:true, showLikes:true, allowRemix:true, style:{layout:"carousel", grain:20}, coverIndex, mediaMeta[], postId?}` plus one `media` part per new file, `onUploadProgress` (554-645). No per-file screening UI; moderation is post-level (held / refused).

### 4.6 Messages (`AestheticPhoneMessages.jsx`, 2477 lines)

Exports: `AestheticPhoneMessages {verseName}` (inbox host, Messages.jsx:2238) and `AestheticPhoneMessagesDetailLayer {verseName}` (full-screen detail, 2370), both mounted by the shell (shell:524, 665-667). Detail-open is derived from `routeState` only: room when `chatMode === "room"` or `activeRoomId`/`activeRoomKey` (not `__pm__`), DM when `activeDmThreadId` (2216-2230); the detail is keyed per conversation so a switch remounts (2446, 2463).

| Block | Classes / data | States | Source |
|---|---|---|---|
| Host | `.av-phone-messages[data-role=phone-messages][data-mode=dm\|room\|inbox]` | inbox made `pointer-events: none` while a detail is open (css:5718-5724) | 2339-2343 |
| Inbox | `section.av-phone-messages-inbox[data-role=phone-messages-inbox][data-segment=dms\|rooms]` (touch swipe `|dx| ≥ 52` toggles segment) → `__header` (`__titleGroup` → `span.__kicker` "{name} DMs", `p.__sub`; `__headerActions` → `__spinner` Loader2, `button.__groupBtn[data-role=phone-dm-create-group]` Users 17); `.__segments[role=tablist][data-role=phone-messages-segments] > button.__segment[role=tab][data-segment][data-active]` (MessageCircle "DMs", Hash "Rooms"); `.__error[role=alert]` + Retry; `.__rooms` / `.__dms`; `.__empty[data-role=phone-rooms-empty\|phone-dms-empty]` (h4 + p) | refreshing, error (403 → "unavailable for this account"), empty per segment | 512-700, 491-509 |
| Inbox row | `button.av-phone-messages-row(.--pinned)(.--dm)(.has-unread)[data-role=phone-room-row\|phone-dm-row][data-room-key][data-room-id][data-pinned][data-thread-id][data-group][data-online]` → `span.__glyph(.--pinned)` (Sparkles/Hash 16) or `span.__avatar` (img / `__avatarFallback` initial, `__groupGlyph` Users 11, `__onlineDot`); `span.__main` (`__title`, `__sub`); `span.__meta` (`__badge` "99+", `__time`) or `__badge` alone | pinned = room named "main" (synthesised if absent); unread from `recipeState.reads[]` or thread `unreadCount` | 593-760 |
| Create group sheet | `AestheticPhoneChatSheet.av-phone-dm-group-draft[data-role=phone-dm-group-create-sheet]` → h4, `label.av-phone-chat-sheet__field` name input, `.av-phone-chat-sheet__list[data-role=phone-dm-group-candidates] > button.av-phone-chat-sheet__member.--button[data-selected]` (Check 14), `__hint`, `__error[role=alert]`, `button.av-phone-chat-sheet__row` Create / Cancel | candidates = 1:1 DMs with a counterpart id | 768-823 |
| Chat detail | `.av-phone-chat-detail[data-role=phone-dm-detail\|phone-room-detail][data-kind=dm\|room][data-sheet-open=attach\|group\|details\|false]` → `header.__header[data-role=phone-chat-header]` (`button.__back`, `button.__avatar.is-link[data-status=active\|idle\|dnd\|offline\|group\|room][data-role=phone-chat-peer-link]` or span, `.__titleGroup` → `button.__title.--link` or h3 + `span.__sub`, `.__headerActions` → `__iconBtn[data-role=phone-chat-group-open]` Users 18 (groups), `__iconBtn.--more[data-role=phone-chat-details]`); `.__statusBanner[role=status]` WifiOff "Reconnecting…" after 2 poll failures; `.__list[data-role=phone-chat-list][data-loading]` → `__loading`, `__loadError[role=alert]` + Retry (403 restricted / 404 not found), `__empty` (span + em), `section.av-phone-chat-day > .av-phone-chat-day__label` (Today / Yesterday / date) + rows, `button.__jump[data-role=phone-chat-new-messages]` "n new messages" when scrolled up; `.__sendError[role=alert]` + Retry; `.__pending[data-role=phone-chat-pending] > __pendingItem` (26px thumb, name, X); `.__replyBar` (`__replyBarAccent`, `__replyBarCopy` b "Replying to …" + em snippet, `__replyBarClose`); `.__composer[data-role=phone-chat-composer]` (`__iconBtn.__attach` Paperclip, hidden `NativeFileInput.__nativeFile accept="image/*,video/*,application/pdf,text/*" multiple`, `textarea.__input` rows 1 Enter sends / Shift+Enter newline, `button.__send` Send 18 bone) | DM bubbles bone-for-self on the left (css:4892-4964); rooms flat Discord-style with `:active` wash (css:4966-5069); polling 2.5s → 30s backoff, visibility-paused, `limit 50`, no pagination, no SSE (63-72, 1115-1136); presence heartbeat 45s (1152-1177) | 1606-2042 |
| Message row | `MessageRow as=article` → `article.rora-msg-swipe.av-phone-chat-msg(.is-self)(.is-pending)(.is-selected)[data-role=phone-chat-msg][data-own][data-msg-id][data-offset]` → `span.rora-msg-swipe-hint[data-armed]` Reply 15; `button.__avatar.is-link[data-role=phone-chat-msg-author-link]` or div; `.__body` → `.__meta` (`__name`, `__time`), `button.__quote[data-role=phone-chat-msg-quote]` (`__quoteBar`, `__quoteCopy` b + em) scrolls to parent, `.__attachments` (`button.__attach.is-image[data-role=phone-chat-image] > img` / `a.__attach.is-file` FileText + b + em), `.__edit` (input + Cancel / Save) or `p.__text` (+ `span.__edited`), `p.__mutationError[role=alert]`; `ThreadMessageActions` menu | swipe-right = reply, long-press = menu + select, tap-select on coarse pointers (`components/threadActions/MessageRow.jsx:140-148`); edit refused for attachments; delete confirm inline | 1742-1932 |
| Sheets | `[data-role=phone-chat-attachment-sheet]` "Attach" (From device, Cancel `.is-danger`); `[data-role=phone-chat-group-sheet]` "Group" (members ≤ 12, Delete group creator-only / Leave group, both `.is-danger`, Close); `[data-role=phone-chat-details-sheet]` "Details" (`__title`, `__hint` Group thread / Direct message / Public room; DM only: Delete thread `.is-danger`, Block permanently disabled; Close) | one `activeSheet` at a time; lightbox clears the sheet | 2045-2177 |
| Lightbox | `.av-phone-chat-lightbox[data-role=phone-chat-lightbox][role=dialog][aria-modal]` → `button.__back[data-role=phone-chat-lightbox-back]` ArrowLeft 22 + `img` | scrim tap, back, Escape close; Tab pinned to back; focus restored; no pinch/pan/swipe | 2179-2207, 1322-1367 |

Intents: `OPEN_CHAT_ROOM {room:{id,name,label}, verseType, verseId}` (2305-2317), `OPEN_DM_THREAD {threadId, label, verseType, verseId}` (2324-2334), `OPEN_PROFILE_EXPANDED {subAccId, tab:"posts"}` from header avatar/title (1:1 only) and bubble avatars (938-957), `LEAVE_CHAT_ROOM {}` / `LEAVE_DM_THREAD {}` on back (2404-2407). Back order: lightbox → sheet → leave (1528-1538). `routeState.phoneMessagesSegment` is written on segment change (2270-2276).

Data: `GET /verses/dm/threads`; `GET /verses/dm/messages {threadId, limit:50}` → `messages[]`, `thread`; `GET /verses/chat/messages {channelKey|room_id, limit:50}`; `POST /verses/dm/thread {participantSubAccIds[], title, isGroup}`; `POST /verses/dm/message` and `POST /verses/chat/send` (JSON `{content, replyToMessageId|replyToId}` or multipart with `attachments[]`); `PATCH|DELETE /verses/{dm|chat}/messages/:id`; `POST /verses/dm/read`; `POST /verses/chat/presence/heartbeat`; `POST /verses/dm/group/leave`; `POST /verses/dm/thread/delete` (2283-2287, 1040-1063, 475-481, 1442-1481, 1369-1413, 1183, 1160-1169, 1548-1578). Absent: keyboard/visualViewport handling, typing indicator, read receipts, request/pending conversations, media pending/review/refused, upload progress, mute/report sheets.

### 4.7 Profile / You, profile stack layer, Boards (`AestheticPhoneProfile.jsx` 1575, `AestheticPhoneBoards.jsx` 527, `AestheticPhoneBoardCover.jsx` 66)

Profile exports: `AestheticPhoneProfile {subAccId, mode:"own"|"other", onOpenScreen, onOpenActivity, onOpenBoardsDetail, onClose, initialTab}` (Profile.jsx:99-107) and `AestheticPhoneProfileLayer {onClose, onOpenBoardsDetail}` which reads `routeState.phoneProfileStack.{subAccId|id, tab}` and renders one `mode="other"` instance inside `.av-phone-fullroute.av-phone-fullroute--profile[data-role=phone-profile-fullroute]` (930-946). The stack is one object, not an array; push happens in verseNav (`OPEN_PROFILE`, `OPEN_PROFILE_EXPANDED`, `OPEN_USER_OVERLAY`), pop is the shell's `closeProfileStack`; the URL is untouched.

| Block | Classes / data | States | Source |
|---|---|---|---|
| Root | `section.av-phone-profile(.av-phone-profile--layer)(.is-private-blocked)[data-role=phone-profile\|phone-profile-stack][data-profile-mode=own\|other][data-private-blocked]`; layer adds `header.av-phone-fullroute__bar` with `button.av-phone-fullroute__icon.--profileBack` + "Profile" | loading `.av-phone-state[data-state=loading]`, error with Retry, stale-with-error `.av-phone-profile__inlineState[role=alert]`, `p.__refreshing[role=status]` | 687-738 |
| Hero | `.av-phone-profile__hero[data-role=profile-collage-banner]` (banner img, `__heroTexture`), `span.__vibe.--banner[data-role=profile-banner-vibe][data-tracker-status]` (Sparkles 13, "private account" or `__vibeLabel` + `em.__vibeStatus`) | tag from `buildTrackerTagModel(readTrackerSnapshot())`; hidden on the layer | 739-770 |
| Identity | `.__identity` → `.__avatar[data-role=profile-avatar-overlap]` (88px, img/initial), `.__nameBlock` (h2, p @user), `.__actions` (own: Pencil "Edit" → settings identity; other: `button[data-follow-state=pending\|following\|follow]` UserPlus + `button` MessageCircle "Message") ; `p.__bio`; `.__stats[data-role=profile-stats] > span[data-stat=followers\|following] > b + em` | follow optimistic via `POST /verses/users/follow/toggle`; Message → `OPEN_DM_THREAD` (creates thread via `POST /verses/dm/thread` if needed) | 666-684, 772-792, 573-664 |
| Quick rail (own) | `.__rail[data-role=profile-quick-rail] > button[data-rail=tracker\|activity\|boards\|settings]` with `span.av-phone-rail-icon` + `span.av-phone-tracker-pulse[data-role=tracker-change-indicator]` when `data-has-change` | pulse from `useTrackerChangeIndicator` (`verses/aestheticTrackerSignal.js:51`) | 794-819 |
| Tabs | `.__tabs[data-role=profile-tabs][role=tablist] > button[role=tab][data-active][aria-controls]` "Posts (n)" / "Boards (n)" / "Saved (n)"; `.__tabPanel[role=tabpanel]` | sticky bone-active segment (css:6327-6368); Arrow/Home/End roving | 821-906, 533-543 |
| Private | `.__private[data-role=profile-private-state]` (Lock 22, h3, p, "Follow request pending") when `!isSelf && (!canViewPrivateContent \|\| !canViewCanvas)` | content not fetched; Message disabled | 291-293, 855-862 |
| Grid | `.av-phone-profile-grid(.is-loading)[data-role=profile-posts-grid\|profile-saved-grid][aria-busy]` of `article.av-phone-profile-grid__item` → `button.__open[data-role=profile-post-open]` (img lazy / span caption / "Post without media"; `em` boardTitle) + own-only `button.__edit` Pencil 13 → `OPEN_POST_MODAL {mode:"edit", postId}`; `.av-phone-profile__empty[data-state=error\|empty]`; inline compact alert | 9 skeleton spans (3×3) | 1438-1522 |
| Boards tab | `.av-phone-profile-boards(.is-loading)[data-role=profile-boards-grid]` of `button.av-phone-board-card` (`AestheticPhoneBoardCover` + `span.av-phone-board-card__meta` b + em "N items · private") → `onOpenBoardsDetail(id, {readOnly: !isSelf, subAccId, title})` | 4 skeletons | 1524-1575, 886-890 |
| Post viewer | portal into `.av-phone-shell`: `section.av-phone-profile-post-viewer[data-role=profile-post-scroll-view][data-av-profile-viewer][role=dialog][aria-modal]` → `header.__bar` (`button.__back` ArrowLeft 19 + em "Profile", h2 "Posts", `__barSpacer`); `.__scroll[data-role=profile-post-scroll-container]` of `article.av-phone-profile-post[data-role=profile-post-view-item][data-post-id]` → `header.__author` (`__avatar`, `__authorText` b + em "@user · date"), `.__media(.is-empty)[data-role=profile-post-carousel][data-count]` → `__carouselViewport > __carouselTrack > __slide` (`ProtectedVideo controls playsInline` / img) + `.__dots > button[data-active][aria-current]`, `.__meta` → `.__stats[data-role=profile-post-inline-stats]` (Heart/MessageCircle/Bookmark 17 counts + Share2 → `SHARE_POST`), `p.__caption`, `button.__commentsToggle[data-open]`, `.__comments[data-role=profile-post-comments]` (`article.__comment` → `__commentAvatar`, b, em, p) / `p.__commentsHint` | `history.pushState({avProfilePostViewer:true})` once, `popstate` closes; Escape; Tab loop; right-swipe `dx ≥ 72` closes; siblings `inert` except `[data-av-sheet-surface]` | 1037-1412, 421-468, 1063-1157 |

Profile intents: `OPEN_POST_MODAL`, `SHARE_POST {postId, post, text, thumbnailUrl, verseType}`, `OPEN_DM_THREAD` (549, 560, 577). Data: `GET /verses/users/subacc/:id` → `user.privacy.{accountPrivate, canViewPrivateContent, canViewCanvas, requestPendingOutgoing}`, `me.id`, `isFollowing`, `dmThreadId`; `GET …/subacc/:id/posts {limit:72}`; `GET /verses/boards {subAccId, previewPerBoard:4, limit:80}`; `GET …/subacc/:id/saved {limit:120}`; `GET /verses/posts/:id/comments` (191-202, 340-360, 493-504). Reloads on `routeState.boardMutationNonce` / `profileBoardsNonce` (395-397).

Boards (`AestheticPhoneBoards {onClose, initialBoardId, readOnly, ownerSubAccId}`, Boards.jsx:49-54):

| Block | Classes / data | Notes | Source |
|---|---|---|---|
| Root/bar | `section.av-phone-fullroute.av-phone-boards[data-role=phone-boards]`; bar back (closes detail first), title = board title / "Boards", Plus "Create board" (owner, list mode) | | 327-338 |
| List | `.av-phone-boards__body` → `.av-phone-boards__grid(.is-loading)[data-role=phone-boards-grid\|phone-boards-loading]` of `button.av-phone-board-card` (cover + meta); `.av-phone-state(.is-inline)[data-state=error\|empty]` | 2-up grid (css:6937-6942) | 294-323 |
| Detail | `.av-phone-board-detail[data-role=phone-board-detail]` → `__head` (h2 title, p description or "N saved items"; `__actions` Share2 17 → `SHARE_BOARD`, MoreHorizontal 18 owner-only), `__privacy` Lock "Private board", `__refreshing[role=status]`, state boxes, `.__masonry(.is-loading)[data-role=phone-board-masonry] > button > img` ("Saved post n") or span "saved" → `OPEN_POST_FOCUS {postId, verseType, post}` meta `phone_board_detail` | 2-column masonry, 8 skeletons | 360-414, 246-255 |
| Sheets | `dataRole=phone-board-sheet` "Board actions" (Edit3 Edit, Trash2 Delete `.is-danger`); `phone-board-delete-sheet` ("Delete board?", `.is-danger` Delete, Cancel, `__error`); `phone-board-form-sheet` with `bodyClassName=av-phone-sheet__card av-phone-sheet__card--form` → `.av-phone-sheet__header` (h3 + X), labels Title / Description / `label.av-phone-sheet__check` Private / Cover image (`NativeFileInput accept=image/*`), `__error`, `button.av-phone-sheet__primary` Save; in-sheet `.av-phone-sheet__confirm[role=group]` "Discard your changes?" when dirty | | 419-511, 457-479 |
| Data | `GET /verses/boards {previewPerBoard:4, limit:80}`; `GET /verses/boards/:id {limit:160}` → `board.items[]`; `POST /verses/boards` multipart; `PATCH /verses/boards/:id?name&description&isPrivate` + multipart `coverImage`; `DELETE /verses/boards/:id` → `BOARD_CREATED` / `BOARD_CONTENT_UPDATED` (no payload) + toast | reload on `boardMutationNonce` | 97-108, 137-143, 174-244 |

BoardCover (`{board}`, BoardCover.jsx:9): `.av-phone-board-card__covers.--single[data-cover-mode=explicit\|single][data-cover-count=1]` (one tile), `.--grid[data-cover-mode=grid][data-cover-count=2\|3\|4]` (CSS lays 2-up, 3 with first spanning two rows, or 2×2, css:6972-6984), `.--empty[data-cover-count=0]` (ImageIcon 24); all `img alt="" loading="lazy"`; explicit cover wins over item covers, max 4 (3-7, 10-11).

### 4.8 Activity (`AestheticPhoneActivity.jsx`)

| Item | Detail | Source |
|---|---|---|
| Root | `section.av-phone-fullroute.av-phone-activity[data-role=phone-activity]`; bar: back/exit-selection `ArrowLeft`, title "Activity", select toggle (`Circle` ↔ `X`) | Activity.jsx:321-330 |
| Toolbar | `.av-phone-activity__toolbar` → `.av-phone-activity__segments[role=tablist]` (All / Unread, `[data-active]`, roving tabIndex) + "Read all" button (`CheckCheck`) | 332-341 |
| States | `.av-phone-activity__skeleton` (7 spans); error/empty `.av-phone-state[data-state]`; `.av-phone-activity__scroll[role=tabpanel][aria-busy]` with `span.__refreshing[role=status]` and inline error | 343-368 |
| Rows | `section.av-phone-activity__requests[data-role=activity-follow-requests] > h3 + article.av-phone-activity-request` (UserCheck 18, Accept / Decline); `section.av-phone-activity__group[data-role=activity-event-group] > h3 (relative-time label) + button.av-phone-activity-row[data-unread][data-selected]` → `span.__dot`, `span.__thumb` (actor avatar → post media → initial `em`), `span.__copy` (`b` title, `em` body), `span.__select` (Check 15 when selected) | 369-397, 427-476 |
| Selection bar | `.av-phone-activity__selection[data-role=activity-selection-bar]`: "N selected", Read / Unread / Delete (Trash2) | 401-408 |
| Sheet | `AestheticBottomSheet role=alertdialog dataRole=activity-delete-confirm bodyClassName=av-phone-sheet__card`: h3, p, `button.is-danger` Remove, Cancel | 410-422 |
| Handlers | row tap: selection mode → toggle; else `markReadOne` then `OPEN_POST_FOCUS` (post targets), `onOpenBoardsDetail(boardId, {readOnly:true})`, `OPEN_USER_OVERLAY {subAccId}`, or the payload's own `intent` | 277-309 |
| Data | `GET /verses/activity {unreadOnly, limit:80}`; `POST /verses/activity/read` / `/unread` / `/read-all` / `/delete {ids}`; `POST /verses/users/follow/request/respond {requesterSubAccId, decision:"accept"\|"deny"}`; reload on `routeState.activityUnreadNonce`; `onUnreadChanged` bumps the shell badge | 120-266 |
| Copy | `activityCopy()` builds "X commented on / saved / requested to follow / followed / mentioned / liked"; `activityGroupLabel()` buckets Just now → minutes → hours → days → weeks → month | utils:346-357; Activity.jsx:35-62 |

### 4.9 Tracker (`AestheticPhoneTracker.jsx`)

| Item | Detail | Source |
|---|---|---|
| Root/bar | `section.av-phone-fullroute.av-phone-tracker[data-role=phone-tracker]`; bar `42px 1fr auto` with `.av-phone-fullroute__actions`: Share (`Share2`, disabled without subAccId) and gold Refresh (`RefreshCw.is-spinning` while refreshing) | Tracker.jsx:406-420; css:5772-5774 |
| States | `.av-phone-tracker__skeleton` (6 spans); error state with Retry; body `.av-phone-tracker__body` with `__refreshing` pill and inline error | 422-445 |
| Hero | `section.av-phone-tracker__hero[data-role=tracker-status-hero]`: Sparkles 22, status eyebrow (`heroEyebrow`: "your core aesthetic" / "your aesthetic is evolving" / "core aesthetic is still forming"), H2 identity label | 446-450, 63-67 |
| Tabs | `nav.av-phone-tracker__tabs[role=tablist]` sticky; `button.av-phone-tracker__tab[data-tracker-tab][data-active][aria-controls=av-phone-tracker-panel]` Aesthetic / Timeline / People / For You with icons 15 and `Lock.av-phone-tracker__tabLock` 11 when `sectionAvailability[key].available === false`; ArrowLeft/Right cycles available tabs; locked tab auto-redirects | 150-155, 370-391, 452-489 |
| Aesthetic tab | `.av-phone-tracker__sections` → `section.av-phone-tracker-card[data-role=tracker-signals]` (h3 "Core signals", `.av-phone-tracker-signals` × 3 `.av-phone-tracker-signal` Trust / Uniqueness / Stability, `.av-phone-tracker-rep` 3 square images, `p.__insight`); `section.av-phone-tracker-relationship[data-role=tracker-relationship]` (`__top` "Core × Lately" + state, `__meter > i` width = alignment, `small`); `section.av-phone-tracker-card[data-role=tracker-lately]` (`.av-phone-tracker-lately__identity`, insight, `.av-phone-tracker-strip` of `button.av-phone-tracker-thumb` with `__overlay`); `section.av-phone-tracker__chips[data-role=tracker-taste-chips]` | 567-652 |
| Timeline tab | two `section.av-phone-tracker-card[data-role=tracker-timeline-core\|lately]` → `__head` (title + "N checkpoints"), `.av-phone-tracker-timeline` of `button.av-phone-tracker-node[data-active][data-ready]` (`i` dot, day, label, trust %), selected `.av-phone-tracker-node__detail` (Status / Trust); else `p.__empty`; locked → `LockedPanel` | 496-519, 654-703, 823-831 |
| People tab | `section[data-role=tracker-people-core\|lately]` → `.av-phone-tracker-people` of `button.av-phone-tracker-person` (`__avatar`, `__body` strong/small/em reason, `__score`) | 521-530, 705-740 |
| For You tab | `section[data-role=tracker-recs-core\|lately]` → `.av-phone-tracker-rec` groups (label Boards / Content / Creators) using thumbs and person rows | 532-559, 742-821 |
| Handlers / intents | `SHARE_TRACKER {subAccId, verseType}`; `OPEN_POST {postId}`; `OPEN_PROFILE_EXPANDED {subAccId, tab:"posts"\|"boards", focus, boards}` | 237-268 |
| Data | `GET /verses/aesthetic/tracker {detail:1, forceRefresh, timezone}` → `{tracker:{snapshot, summary, details:{sections, sectionAvailability}}}`; `POST /verses/aesthetic/tracker/refresh`; display-trust formulas ported from desktop (`coreConfidenceForDisplay`, `latelyTrustForDisplay`, `timelineTrustForPoint`); `projectTrackerSnapshot()` from `verses/trackerStore.js:113` wins when `metrics.lately.displayed` exists | 177-233, 86-132, 305-314 |

### 4.10 Settings (`AestheticPhoneSettings.jsx`)

| Item | Detail | Source |
|---|---|---|
| Root/bar | `section.av-phone-fullroute.av-phone-settings[data-role=phone-settings]`; bar: back (dirty → confirm sheet), "Settings", Save icon (disabled unless dirty) | Settings.jsx:252-261, 213-219 |
| Tabs | `nav.av-phone-settings__tabs` horizontal scroll, `button[data-active]` Profile / General / Feed / Discovery / Tracker / Notifications / Privacy; `initialSection` from `routeState.phoneSettingsSection` | 241-249, 277-283; shell:654-659 |
| Groups | `section.av-phone-settings__group[data-role=settings-identity\|general\|feed\|discovery\|tracker\|notifications\|privacy] > h2` | 285-420, 450-457 |
| Rows | `label.av-phone-settings-row` (text/textarea/select), `.av-phone-settings-row--toggle` (native checkbox), `.av-phone-settings-row--action` (pill button; `small[data-state=done]` "Last reset …"); copy stack `.av-phone-settings-row__copy > b + small` | 459-527 |
| Media | `.av-phone-settings-media[data-role=settings-profile-media]` → `__banner` (122px) and `__avatar` (82px, radius 18) each with a floating `label` + hidden `NativeFileInput accept=image/*`; "Uploading" label state | 529-552; css:8267-8335 |
| Dirty bar | `.av-phone-settings__dirty[data-role=settings-dirty-bar\|settings-save-error]`: "Unsaved changes", error `em`, Discard, Save (bone) | 424-436 |
| Sheet | `AestheticBottomSheet dataRole=settings-dirty-confirm bodyClassName=av-phone-sheet__card`: Discard and close (`.is-danger`), Save (`.av-phone-sheet__primary`) | 438-445 |
| Data | `GET /verses/settings` → `settings`; `PATCH /verses/settings {patch}` built from dirty paths only; `POST /verses/settings/profile-media (multipart file, kind, verseType, verseId)` → `url`; `patchUserSubAccount(response.subAccount)` | 151-239 |
| Schema | `profile.{username,displayName,bio,banner,pfp}`, `ui.{theme,accent,reduceMotion,compactMode}`, `feed.{defaultLane,autoplay,showSensitive,defaultSort}`, `discovery.{showEmergentStyles,showTasteRow,saveSearchHistory,discoverable,emergentSensitivity}`, `taste.{tracking,resetAt}`, `tracker.{showWidget,focus,showLatelyLayer,autoRefresh,refreshIntervalSec,showPulse,showExplanations,showBadges}`, `privacy.{accountPrivate,allowDMs,allowFollows,profileVisibility}`, `notifications.{likes,comments,follows,dms}` — mirrors desktop `settingsBlock.jsx` 1:1 | 17-73 |

### 4.11 Cross-surface index: intents and endpoints

Intent types emitted by the phone (desktop/tablet can reuse the same vocabulary and the verseNav handlers already branch on `isAestheticPhone`):

| Intent | Emitted by | Handled at |
|---|---|---|
| `OPEN_POST_FOCUS` / `OPEN_POST` | Feed, Explore, Activity, Boards, Post Focus (related), Tracker, shell (direct URL) | verseNav.jsx:4646-4740 |
| `CLOSE_POST_FOCUS` (`forcePhoneTab`, `ignorePFReturnTo`) | Post Focus | verseNav.jsx:4812-4870 |
| `OPEN_POST_MODAL {mode, postId, seed, presetAesthetic}` | shell (Compose tab), Post Focus (edit), Profile grid (edit) | verseNav.jsx:5067-5102 |
| `POST_CREATED {postId, mode}` | Composer, Post Focus (delete) | verseNav (feed nonce + return) |
| `OPEN_PROFILE` / `OPEN_PROFILE_EXPANDED {subAccId, tab, focus, boards}` / `OPEN_USER_OVERLAY {subAccId}` | Feed, Post Focus, Messages, Tracker, Explore, Activity | verseNav.jsx:2551-2660, 4473-4490 |
| `PROFILE_EXPANDED_GO_TO_POST` | (desktop profile; phone branch exists) | verseNav.jsx:2692-2724 |
| `OPEN_DM_THREAD {threadId, label}` / `OPEN_CHAT_ROOM {room}` / `LEAVE_DM_THREAD` / `LEAVE_CHAT_ROOM` | Messages, Profile (Message) | verseNav.jsx:4329-4358 and room handlers |
| `OPEN_ACTIVITY_OVERLAY` | (topbar bell goes through the shell's `handleSelect` instead) | verseNav.jsx:5254-5272 |
| `OPEN_VERSE_SETTINGS {sectionId}` / `CLOSE_VERSE_SETTINGS` | external callers | verseNav.jsx:5298-5386 |
| `SET_FEED_SEED {seed}` / `CLEAR_FEED_SEED` / `SET_AESTHETIC_FILTER {aestheticId}` | Explore, Post Focus (hashtag), Feed chips | routeState `feedSeed` / `aestheticFilter` |
| `SHARE_POST` / `SHARE_BOARD` / `SHARE_TRACKER` | Post Focus, Profile viewer, Boards, Tracker | verseNav share-sheet builders |
| `OPEN_REPORT_TARGET_SHEET {target_type:"post", post_id, contextLabel}` | Post Focus | shared report sheet |
| `BOARD_CONTENT_UPDATED` / `BOARD_CREATED` | Post Focus save sheet, Boards | consumers refetch on `routeState.boardMutationNonce` |
| `EXIT_VERSE` | Topbar | verseNav.jsx:2289 |

### 4.12 Consolidated state matrix

| Surface | Loading | Refreshing | Empty | Error | Private / restricted | Media states | Disabled / busy | Selected / pressed | Keyboard |
|---|---|---|---|---|---|---|---|---|---|
| Feed | 6-span shimmer skeleton (Feed.jsx:625, 681-689) | "Refreshing your feed…" pill (627-629) | `.av-phone-state[data-state=empty]` + "Open Explore" (639-657) | `[data-state=error][role=alert]`, inline when items exist (631-637) | hidden items via `excludeIds` (275) | video via `ProtectedVideo`; lazy img; no broken fallback | like/hide optimistic with rollback toast (415-556) | `.is-liked`, `.is-active` toggles, `.is-hide-mode` (573-583, 699) | tab bar hides (shell:575) |
| Explore | 4 rail skeletons, 6 result skeletons (Explore.jsx:950, 815) | `em` "Refreshing"/"Searching" (736, 798) | discovery empty, rail empties, "No content yet.", "No people found." (754, 986, 844, 884) | notice + Retry (724-731), `__error[role=alert]` (838, 877) | — | `data-has-image=false` decorative fill | seed trending cards `disabled` (971) | discovery `.is-active[aria-pressed]`, tab `.is-active` (740-747, 666) | overlay opens on focus (626) |
| Post Focus | `__loader` (PostFocus.jsx:1051) | — | related empty, comments empty, boards empty (1233, 1790, 1946) | `__errorState` + Return (1055); comment/board errors + Retry (1782, 1938) | seed assets lose comment/save (1129, 1151) | `.is-broken[data-state=broken-media]` (952); viewer `data-state` | gallery/viewer arrows, send, board rows (997, 1565, 1820, 1971) | `.is-on[aria-pressed]`, `.is-saved[data-saved]`, dots `.is-active` (1120, 1967, 1006) | `data-keyboard-open` (905) |
| Composer | `__loading` edit boot (Composer.jsx:843) | upload `role=progressbar` + "{pct}%" (821-838, 785) | `__emptyTile` "Add media" (865-877) | `__alert--error` ×2 + Retry (789, 810) | held → `--review`; refused → Retry hidden, publish locked (801, 813, 398) | tile `data-cover`/`data-existing`; no per-file status UI | every control `disabled` while uploading; publish `disabled={!canPost}` | tile `data-active`, CW `aria-pressed`, option `data-selected`, `__switch[data-on]` (893, 1099, 1192, 1114) | toolbar re-pads under `data-keyboard-open` (css:3908) |
| Messages | `__spinner`, `__loading` (Messages.jsx:525, 1711) | poll-driven; "Reconnecting…" banner after 2 failures (1693) | rooms/DMs empty, thread empty (675, 692, 1731) | inbox error + Retry (575), `__loadError` (1718), `__sendError` (1935), `__mutationError` (1908) | 403 → "unavailable for this account" / "restricted" (2289, 1090) | image attachments → lightbox; others → file links; pending tray | attach/input/send `disabled` while sending; sheet rows busy (1998, 2023, 2038, 2100) | `.has-unread`, `.is-self`, `.is-pending`, `.is-selected`, `data-selected` (632, 1767-1768, 793) | none (fixed layout reflows) |
| Profile | `.av-phone-state[data-state=loading]`, 9/4 skeleton spans (Profile.jsx:714, 1449, 1525) | `__refreshing[role=status]`, inline alert (736, 729) | `__empty[data-state=empty]` per tab (1465, 1541) | state box + Retry; inline compact alert (718, 1456, 1474) | `.is-private-blocked` + `__private` (689, 855); "Follow request pending" (860) | carousel `.is-empty`; `ProtectedVideo controls` | follow/message `disabled` while busy or blocked (675, 679) | tab `data-active`, `data-follow-state`, comments `data-open`, dots `data-active` (836, 675, 1266, 1360) | — |
| Boards | 4 / 8 skeletons (Boards.jsx:295, 388) | `__refreshing[role=status]` (389) | "No boards yet." / "This board is empty." (303, 397) | state box `.is-inline` + Retry (296, 390); `av-phone-sheet__error` (450, 502) | `readOnly` hides Plus/More, disables Edit/Delete (333, 380, 439) | cover `data-cover-mode` / `data-cover-count` | Share `disabled` without id; Save/Delete `disabled` while saving (379, 451, 503) | — | — |
| Activity | 7 skeletons (Activity.jsx:343) | `__refreshing[role=status]`, `aria-busy` (361, 360) | caught-up / no activity (352-357) | state box + Retry, inline (344, 362) | — | thumb → avatar → media → initial | Read all / selection buttons `disabled` while busy (337, 404-406) | row `data-unread`, `data-selected`; segment `data-active` (436-437, 334) | — |
| Tracker | 6 skeletons (Tracker.jsx:422) | `__refreshing` + spinning icon (438, 417) | `__empty` per card (699, 736, 751) | state box + Retry, inline (428, 439) | locked tabs `disabled[aria-disabled]` + `LockedPanel` (476, 823) | rep images, thumbs with fallback initial | Share `disabled` without subAccId; Refresh while refreshing (413, 416) | tab `data-active`, node `data-active`/`data-ready` (479, 673-674) | — |
| Settings | 8 skeletons (Settings.jsx:264) | "Saving" label (429) | — | state box + Retry; dirty bar `em` error (268, 427, 433) | taste toggle `disabled` after reset (339) | banner/avatar previews; "Uploading" label | Save `disabled` unless dirty (258, 429) | tab `data-active`; `small[data-state=done]` (279, 494) | 16px inputs |

Endpoint families (all with `{verseType, verseId}`): feed `GET /verses/feed`, `GET /verses/feed/item`, `POST /verses/feed/event`, `POST /verses/feed/seed-event`, `POST /verses/posts/:id/like`; posts `GET /verses/aesthetic/posts/get`, `POST /verses/aesthetic/posts/create|update`, `DELETE /verses/aesthetic/posts/:id`; comments `GET|POST /verses/posts/:id/comments`, `PATCH|DELETE …/comments/:commentId`; boards `GET|POST /verses/boards`, `GET|PATCH|DELETE /verses/boards/:id`, `GET /verses/boards/my-saves`, `POST /verses/boards/:id/items`, `DELETE /verses/boards/:id/items/:postId`; search `GET /verses/search/history`, `DELETE /verses/search/history/:id`, `POST /verses/search/submit`, `GET /verses/aesthetic/discovery`, `GET /verses/aesthetics/explore`, `GET /verses/users/search`; users `GET /verses/users/subacc/:id`, `…/posts`, `…/saved`, `POST /verses/users/follow/toggle`, `POST /verses/users/follow/request/respond`; messaging `GET /verses/dm/threads`, `GET /verses/dm/messages`, `POST /verses/dm/thread`, `POST /verses/dm/message`, `POST /verses/dm/read`, `POST /verses/dm/group/leave`, `POST /verses/dm/thread/delete`, `GET /verses/chat/messages`, `POST /verses/chat/send`, `POST /verses/chat/presence/heartbeat`, `PATCH|DELETE /verses/{dm|chat}/messages/:id`; activity `GET /verses/activity`, `GET /verses/activity/unread-count`, `POST /verses/activity/read|unread|read-all|delete`; tracker `GET /verses/aesthetic/tracker`, `POST /verses/aesthetic/tracker/refresh`; settings `GET|PATCH /verses/settings`, `POST /verses/settings/profile-media`.

---

## 5. Media rules

- Object-fit: `cover` for all cards, tiles, avatars, hero slides, carousel slides, profile grid, board covers, thumbs (`css:617-624, 1328-1335, 1848-1854, 2267-2272, 6508-6515, 6771-6777, 7672-7676`); `contain` only in the immersive viewer and chat lightbox (3105-3112, 5379-5384) and inline chat image attachments (4842-4852, `min 96px`, `max-width min(72vw, 260px)`, `max-height 320px`).
- Aspect ratios: feed cards cycle 4/5 · 1/1 · 3/4 · 5/7 by index (597-611), compact forces 1/1 (613-615); related tiles cycle 4/5 · 1/1 · 3/4 · 5/7 (2244-2265); discovery 4/3 (1301); Post Focus hero fixed `clamp(430px, 58dvh, 620px)` (1813); profile post media square (6733); profile grid square via ratio box (6502-6506); board covers square (6959); tracker rep squares (7666); tracker thumbs `124px` wide 3/4 (7772-7773); composer tiles `138×184` (3538-3539).
- Grids: feed/result/related/board-detail masonry are CSS `column-count: 2` with `column-gap 10/8/5px` and `break-inside: avoid` (523-527, 2231-2234, 7097-7115); profile grid `repeat(3, minmax(0,1fr)); gap 3px` (6482-6486); boards `repeat(2, minmax(0,1fr)); gap 10px` (6937-6942); discovery `1fr 1fr; gap 12px` (1258-1268); rails are `grid-auto-flow: column` with `grid-auto-columns minmax(132px, 42%)` (explore) / `minmax(156px, 56%)` (style) and `scroll-snap-type x proximity` (1370-1381, 1506-1517); tracker strips are flex with `-16px` bleed margins (7755-7763).
- Loading/placeholder: `loading="lazy"` on images (Feed.jsx:708, Activity.jsx:443); media boxes carry `rgba(255,255,255,.04)` fills before paint; skeleton shimmer in §3.12; `[data-has-image="false"]` decorative radial fill (1443-1453); avatar fallbacks are display-italic initials on ember/neutral fills (2057-2070, 4309-4315, 6007-6021).
- Broken media: Post Focus `.av-phone-postFocus__slide.is-broken` + `__brokenMedia` copy (1856-1888); `ProtectedVideo` renders `data-media-state="error"` plus a `.rora-media-state` "Video could not play … Retry video" block (`components/media/ProtectedVideo.jsx:12-31`).
- Video: feed cards use `ProtectedVideo muted loop playsInline preload="metadata"` (Feed.jsx:706); `ProtectedVideo` streams through the cookie-bearing WebView with `crossOrigin="use-credentials"` when native (ProtectedVideo.jsx:8-22). Immersive viewer `touch-action: pinch-zoom` (3043).
- Caption/overlay gradients: card `::after` from 34% height `rgba(0,0,0,.82) → .46 at 58% → transparent` (570-577); discovery `.72 → .12` (1337-1342); trending/style shade `.82 → .18 at 58% → transparent` (1455-1461); tracker thumb `transparent → rgba(0,0,0,.78)` (7799-7808); hero `rgba(0,0,0,.2) → .6` (1814). On-media text is `rgba(255,255,255,.92–.95)` with a text-shadow (649, 685, 716-717).

---

## 6. Motion

| Name / selector | Duration · easing | Animates | Source |
|---|---|---|---|
| `av-phone-tab-forward` / `-back` | 220ms `cubic-bezier(.2,.82,.2,1)` both | routePane opacity 0→1, `translate3d(±14px,0,0)→0`; direction from `TAB_ORDER` index comparison; shell clears `data-route-phase` after 300ms or on `animationend`; skipped under reduced motion | css:323-357; shell:367-395 |
| `av-phone-route-rise` | 320ms `cubic-bezier(.2,.86,.2,1)` (Post Focus); 220ms `cubic-bezier(.32,.72,0,1)` (profile post viewer) | opacity 0→1, `translate3d(0,18px,0) scale(.985)` → identity | css:1794-1802, 6598 |
| `av-phone-viewer-in` / `-out` | 180ms ease-out / ease-in | opacity | css:3044-3059 |
| `av-phone-shimmer` | 1.2s ease-in-out infinite | background-position 180% → -40% | css:1588-1591 |
| `av-spin` / `av-phone-spin` | 1.4s / 900ms linear infinite | rotate 360 | css:4106-4108, 5824-5830 |
| `av-phone-tracker-pulse` | 1.9s ease-out infinite | gold box-shadow ring 0 → 7px → 0 | css:6251-6267 |
| `av-phone-comments-open` | 180ms `cubic-bezier(.32,.72,0,1)` | opacity + `translate3d(0,-4px,0)` | css:6865-6875 |
| Sheet enter/exit | card transform 220ms `cubic-bezier(.32,.72,0,1)` in, 180ms out; scrim opacity 180ms ease; drag disables transition | translate3d Y 100% ↔ 0 | css:2369-2405; BottomSheet.jsx:5, 161-191 |
| Tab bar hide | 180ms ease | translateY(100%) + opacity | css:1650-1660 |
| Tab button / icon | 180ms `cubic-bezier(.22,.72,.16,1)` | color, background, box-shadow, transform (`scale(1.03)` active) | css:1695, 1707-1711, 1735 |
| Icon/chip hover | 120ms ease (topbar, feed icons); 140ms ease (vibe tag, dots, reply affordance); 160ms (room row bg) | background/border/opacity/color | css:233, 419, 2004, 2131, 4989, 5093 |
| Switch | 120ms ease-out | background, knob transform | css:3832, 3843 |
| Progress bar | width 120ms ease-out | | css:3431 |
| Pressed feedback | `:active` on room rows `rgba(255,255,255,.025)`, settings action `.12`, vibe tag darker; reply affordance brightens to accent on `:active` of the row | | css:4992-4995, 8175-8177, 2134-2140, 5101-5109 |
| Reduced motion | global: `animation-duration .01ms; iteration-count 1; transition-duration .01ms; scroll-behavior auto` (last-wins); targeted: route/viewer animations off, sheet transitions off and forced open positions, smooth scroll off | | css:5895-5908, 6269-6302; shell:379-382; BottomSheet.jsx:177-179 |

---

## 7. Navigation model

- **Tab order**: feed → explore → compose (elevated, not a pane) → messages → you (`TabBar.jsx:18-24`); `activity` is a URL pseudo-tab reached from the bell or a direct URL and renders no pane (`shell:43, 535-541`).
- **URL contract** (`shell:35-81`): `/verse/<slug>/feed`, `/explore`, `/messages`, `/profile` (tab `you`), `/activity`, `/boards` (+ `/board`), `/tracker`, `/settings`, `/feed/item?postId=` (Post Focus; `focusPostId` accepted and repaired to `postId`, `shell:96-104, 178-188`), `/compose` and `/compose?postId=` (edit). `verseNav.jsx` phone branches write these: `OPEN_POST_FOCUS`/`OPEN_POST` → `/feed/item?postId=` with `postFocusReturnTo` + `postFocusStack` (max 24) and `transitionDirection` (4646-4740); `CLOSE_POST_FOCUS` pops the stack (replace) or returns to `postFocusReturnTo` restoring `phoneFeedScrollRestore` (4812-4870); `OPEN_POST_MODAL` → `/compose[?postId]` (5067-5102); `OPEN_PROFILE` / `OPEN_PROFILE_EXPANDED` → `/profile` for self, else `phoneProfileStack` (state-only, replace) (2551-2660); `OPEN_USER_OVERLAY` → `phoneProfileStack` (4473-4490); `OPEN_DM_THREAD` → `/messages` with `chatMode:"dm"`, `activeDmThreadId` (4329-4358); `OPEN_ACTIVITY_OVERLAY` → `/activity` with `phoneReturnTab` (5254-5272); `OPEN_VERSE_SETTINGS` → `phoneYouScreen:"settings"` (5298-5311, 5349-5365); `CLOSE_VERSE_SETTINGS` → replace `/profile` (5373-5386); `EXIT_VERSE` (2289) is the universal exit from the topbar X.
- **Layer classes**: tab panes are inline in `.av-phone-content`; full-screen route layers (z 50) are Post Focus, Composer, Chat detail, Activity, Boards, Tracker, Settings, Profile stack; sheets (z 60+) are the unified bottom sheet; Explore's search overlay is an in-pane absolute layer (css:1106); the immersive viewer (z 55) and chat lightbox (z 60) are modal media layers.
- **Scroll ownership**: exactly one scroller per screen — `.av-phone-content` for tab panes (css:295-306), each full route's own body (6925-6935, 4601-4614, 3438-3448, 1788), explore's internal `__scroll` / overlay (871-880). Post Focus and Composer never toggle `overflow` on the feed; they make it `pointer-events: none` so `scrollTop` survives (3201-3215). Sheets freeze the content scroller (2435-2441).
- **Back / Escape / dismiss**: tab switches `replace` history (shell:348-352); Post Focus/compose push; sheets close on Escape (capture), backdrop tap, grip swipe (BottomSheet.jsx:247-301); the topmost sheet owns Escape so a route's own Escape listener does not double-close; Activity's back exits selection mode first (Activity.jsx:311-318); Settings' back asks to discard when dirty (Settings.jsx:213-219).
- **Tab bar hide rules**: keyboard open (inset > 80px), Post Focus, Composer, Messages detail, any Phase-6 full route or profile stack (shell:289-321, 544-575); the hidden bar and covered topbar/content become `inert` + `aria-hidden`.
- **Scroll restoration**: feed scrollTop captured on open (`Feed.jsx:447-463`, `shell:499-503`), stored as `phoneFeedScrollTop`, re-applied via `phoneFeedScrollRestore` after the first layout pass (`Feed.jsx:322-344`); tab changes reset to top unless a restore is pending (shell:397-408).

---

## 8. Personalization

- **Verse accent choice** (`ui.accent`, 11 family values + 5 legacy aliases, `verses/aestheticAccentChoices.js:7-27`) is offered in Settings → General (`Settings.jsx:108-113, 303-309`) and written through `PATCH /verses/settings`. It is applied as `data-accent` on `.verse-surface` and resolved to `--vs-accent` by `ACCENT_CSS` (`aestheticAccentChoices.js:33-50`; `Verse.jsx:643, 709`). **The phone stylesheet never reads `--vs-accent` or `data-accent`** — every phone colour is the fixed token set in §1.1 (confirmed by grep: no `--vs-accent`/`data-accent` references under `verses/aestheticPhone/`). So on phone the accent setting is stored but visually inert; a desktop/tablet build should decide explicitly whether `--av-accent` stays fixed ember or maps from `--vs-accent`.
- **Theme / reduce motion / compact mode** (`ui.theme`, `ui.reduceMotion`, `ui.compactMode`) are likewise stored (Settings.jsx:296-311) but the phone only honours the OS `prefers-reduced-motion` query (css:5898, 6269; shell:379), not the saved toggle.
- **Feed lane** (`feed.defaultLane`) does reach the phone: it is passed as `lane` on `GET /verses/feed` (Feed.jsx:245, 274).
- **Search-chip tones**: the feed's search seed chip is tinted by keyword family (goth/y2k/soft/grunge/scene/dream) through inline `--av-chip-*` vars (Feed.jsx:147-202; css:509-514). This is the only per-content colour override in the phone CSS.
- **Tracker colours**: the tracker surface is fixed gold (`--av-gold`) on neutral cards (css:7372-7513, 7567-8057); meters and chips do not take the per-aesthetic accent. The per-aesthetic theme map (`verses/aestheticThemeMap.js:13-116`: accent hex, font stack, emoji, family per seed key, fallback `#9cb5d8` grotesk) and `aestheticTagTheme()` (`verses/aestheticTrackerTag.js:59-130`: `color-mix(in oklab, var(--atrk-accent, <accent>) 58%, <accent> 42%)`, `textShadow`, per-family font) exist for the desktop tracker card/banner tag; the phone Tracker/Profile files do not import them (grep: no `themeForAesthetic`/`AESTHETIC_THEMES` under `aestheticPhone/`). The profile vibe banner uses the fixed gold/bone treatment (css:6069-6110). Desktop/tablet parity therefore has a choice to make: keep the phone's fixed gold, or adopt the richer per-aesthetic tinting the desktop tracker already has.
- **Fixed by design**: bg, panels, glass, surfaces, borders, ink, accent ember, gold, bone, both font stacks, radii, blur, motion curves (all `css:22-76`). **User-chosen but phone-inert**: accent family, theme, reduce-motion toggle, compact mode. **User-chosen and live**: feed lane, hide/compact feed toggles (session state, `Feed.jsx:222-223`), tracker focus/refresh settings (consumed server-side).

---

## 9. Design rules vs phone consequences

| Design language (carry to desktop/tablet) | Phone-only consequence (do not copy literally) |
|---|---|
| Near-black neutral base `#020203`, warmth only as a `.012–.016` radial whisper (css:41-49, 89-99) | `position: fixed` texture on the root (css:91) |
| Three-tier white surfaces `.024 / .042 / .066` + `.028` card, borders `.105 / .065` (css:58-68) | — |
| Ember accent `#d96f68` for signal, gold `#d6b56a` reserved for tracker/featured, bone `#efe6d8` for the primary action (css:41-45, 71-74) | — |
| Dark ink on bone/accent is warm near-black (`#1a0e0a` family), never pure black (css:289, 810) | — |
| Playwrite IS display at light weights (360–380) for titles, synthesized italic only for small names/sheet titles; Inter body; uppercase micro-labels at `.62–.74rem` with `.08–.18em` tracking (css:75-76, 191-211, 381-399, 1721-1725) | `padding-block: 2px; line-height 1.28` crop guard for Playwrite ascenders (css:8371-8393) |
| Radius family: pills for actions/labels, 8px media cards, 10–12px rows/inputs, 14px state boxes, 18px sheet/bubble corners (§1.3) | `0 0 10px 10px` sticky profile tabs (css:6337) |
| 1px hairline borders everywhere, glass chrome `rgba(5,5,7,.88)` + `blur(18px) saturate(140%)` (css:56, 1646-1649) | `position: sticky` topbar/tabbar, `height: 100dvh` shell (css:161, 171, 1641) |
| On-media chips: `rgba(0,0,0,.46–.48)` fill, `rgba(255,255,255,.12)` border, `blur(10px)` (css:637-690) | — |
| Bottom-anchored sheets with a grip, `.82` scrim, `18px` top radius, `220ms/180ms` `cubic-bezier(.32,.72,0,1)` (css:2343-2434) | full-width, `85dvh` cap, swipe-to-dismiss, portal + inert siblings (BottomSheet.jsx) |
| Motion: 120–180ms ease for hover/press, 220ms for tab/sheet, 320ms rise for route entry, `cubic-bezier(.2,.82,.2,1)` / `(.32,.72,0,1)` families, reduced-motion respected (§6) | horizontal `±14px` tab slide direction (css:337-357) |
| Feedback vocabulary: optimistic update + rollback + toast on failure (Feed.jsx:514-556); inline `.av-phone-state` error/empty boxes with a bone Retry; "Refreshing …" status pills; dashed boxes for "nothing here"; gold pulse for "something changed" (css:6236-6267) | — |
| Lucide at 1.9 stroke (2.1 inside icon buttons), 18–22px glyphs (css:114-147) | 20px topbar glyphs sized for thumb distance (css:243-261) |
| Masonry with index-cycled aspect ratios (4/5, 1/1, 3/4, 5/7) and caption gradient from 34% (css:564-615) | `column-count: 2` (css:525) |
| Inbox: pinned rooms gold-edged, unread ember-edged; DM bubbles bone-for-self; rooms are flat Discord-style rows (css:4255-4267, 4789-4796, 4966-5069) | `max-width min(80%, 340px)` bubbles (css:4744) |
| Tracker: gold eyebrows at `.62–.7rem` uppercase, display-italic numerals, `7px` gold meters (css:7421-7450, 7576-7584) | horizontal strips with `-16px` bleed (css:7755-7763) |
| — | `16px` gutters (css:304), `50px` topbar, `58px` tab bar, `86px` tab clearance (css:24-27), `16px` input floor for iOS zoom (css:107-112), `env(safe-area-inset-*)` paddings, single column, full-screen route layers at z 50, `touch-action: manipulation` (css:104), `-webkit-overflow-scrolling: touch`, `contain: paint` on the scroller (css:305), hero `58dvh` (css:1813), related panel sticky height `calc(100dvh - 86px - safe)` (css:2186-2189), `data-keyboard-open` toolbar re-padding (css:3904-3910) |

---

## 10. Phone defects noticed in passing (not fixed)

1. `css:8167` reads `var(--av-line, rgba(255,255,255,.18))` but `--av-line` is never defined in the phone stylesheet; the fallback always wins.
2. `css:1084-1093` `.av-phone-segments button` sets no `font-size`, so explore segments inherit the 16px `:where(input…)` rule only if they are inputs; as buttons they inherit `verse.css` defaults and look larger than every other segment (`.78–.84rem`).
3. `public/fonts/rora-fonts.css:52-58` ships Playwrite IS at weights 100–400 normal only; every `font-weight: 500` / `font-style: italic` display rule (e.g. css:788-795, 4044-4075, 6036-6044, 7396-7403) is synthesized, which is why css:8371-8393 has to un-italicize many titles after the fact.
4. `css:35-36` declare `--av-z-backdrop: 40` and `--av-z-sheet: 45`, but no rule uses them; the unified sheet layers at `calc(60 + index)` (css:2346), so the documented z-scheme (css:17-19) is stale.
5. `shell:361` `const renderedTab = useMemo(() => phoneTab, [phoneTab])` is a no-op memo.
6. `shell:636-641` renders the profile stack layer *and* `shell:627-634` Post Focus from the same shell; `OPEN_POST_FOCUS` deletes `phoneProfileStack` (verseNav.jsx:4724) so opening a post from another user's profile drops the profile layer — the comment at verseNav.jsx:2642-2650 says the viewer inside the profile layer exists to avoid exactly that, so there are two code paths for "post from a profile".
7. `Feed.jsx:706` passes no `poster` or `aspectRatio` to `ProtectedVideo`; the card's `::after` gradient and `min-height 132px` are the only things holding the box before metadata loads.
8. `css:1189-1195` duplicates `.av-phone-user-row` grid declarations under `.av-phone-history__row` with identical values.
9. `Settings.jsx:310-311` collects `ui.reduceMotion` and `ui.compactMode` but nothing in `aestheticPhone/` reads them (see §8); the toggles are honest only in the sense that they persist.
10. `css:4664-4679` `.av-phone-chat-day__label` is a pill with no `max-width`/ellipsis; a long localized date can widen past the list.
11. `Activity.jsx:433-456` the whole row is a `<button>` containing `<img>` and text; fine, but the `span.__select` renders inside the button so selection has no separate accessible control (screen-reader users get one combined action).
12. `Tracker.jsx:608-609` the relationship meter is `aria-hidden` and the only textual alignment value is in `small` below it; the three signal meters at 575-589 expose no `role="meter"`/`aria-valuenow`.
13. `PostFocus.jsx:946, 1075, 1083, 1224, 1552, 1718`, `Profile.jsx:1496-1503`, `Boards.jsx:409`, `Explore.jsx:749, 834, 863, 973`, `Messages.jsx:1862` — no `<img>` anywhere in the phone has an `onError` fallback; only the "no URL at all" case gets the `__brokenMedia` / initial treatment. `ProtectedImage` (`components/media/ProtectedImage.jsx`) is never imported by any phone file although `ProtectedVideo` is.
14. `PostFocus.jsx:694-713` a seed-asset like cannot be undone and forces the count to `max(optimistic, 1)`; `aria-pressed` stays true.
15. `PostFocus.jsx:798-811` delete emits `POST_CREATED {mode:"delete"}`; the intent name misleads downstream readers. `PostFocus.jsx:817-826` Copy link gives no toast.
16. `PostFocus.jsx:1857-1860` a failed `/verses/boards/my-saves` is swallowed, so every board shows "Save" and a tap re-POSTs an existing item.
17. `PostFocus.jsx:1112-1114` caption has no clamp/expand; `PostFocus.jsx:19-29` header endpoint list is stale (omits DELETE post, PATCH/DELETE comment, wrong items path).
18. `Composer.jsx:1141-1150` "Camera" is byte-identical to "Media" (no `capture`); `Composer.jsx:810-817` the "reselect your files" recovery Retry can post a recovered caption without the missing files; `Composer.jsx:1125-1173 vs 849` the toolbar stays live while the body is hidden in review; `Composer.jsx:412-418` over-limit / unsupported files are dropped silently; `Composer.jsx:761` eyebrow hard-codes "Aesthetics Verse".
19. `Explore.jsx:824 vs 959` content-search images skip `resolveMediaUrl` while trending images use it; `Explore.jsx:437-459` history pick never patches `routeState` the way submit/pickSeed do; `Explore.jsx:502-541 + 299-327` handle lookup double-fetches users; `Explore.jsx:815-823` stale results stay visible while a new query loads.
20. `Messages.jsx:1232-1239` unmount cleanup closes over the initial `files` so pending object URLs leak; `Messages.jsx:512-518 + 768-823` touch swipe inside the portaled group sheet still bubbles to the inbox and can flip the segment; `Messages.jsx:2097` creator check reads camelCase on the raw thread while the normalizer accepts snake_case; `Messages.jsx:2158-2166` "Block" is a permanently disabled dead control; `Messages.jsx:1190-1195 + 1276-1305` two auto-scroll effects race; `Messages.jsx:2270-2276` `phoneMessagesSegment` is write-only; `Messages.jsx:549-572` tabs lack `aria-controls`/`tabpanel`.
21. `Profile.jsx:1229-1231` the viewer always shows the profile owner's avatar beside another author's name on saved items; `Profile.jsx:1541-1547` boards empty copy addresses the viewer as owner on other people's profiles; `Profile.jsx:399-412` the Saved tab silently falls back to board previews; `Profile.jsx:436-468` the viewer's pushed history entry is orphaned when the context resets, and any `popstate` closes it; `Profile.jsx:744 vs 269-271` the tracker tag is gated on `!isLayer`, not `isSelf`.
22. `Boards.jsx:185-204` PATCH sends scalars in the query string and only `coverImage` in the body, POST sends everything in the body; `Boards.jsx:212, 233` `BOARD_CREATED` / `BOARD_CONTENT_UPDATED` carry no `boardId`; `Boards.jsx:329` back label is always "Back" though it alternates between closing a detail and closing the screen.
23. Not a defect: `inert={true}` usage (PostFocus 917/1045, shell 606, Topbar 47, TabBar 54, Explore 710) is valid — `package.json` pins React 19.2.7.
