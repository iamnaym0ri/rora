// Release 2.2.19g (owner brief B2): the evaluation corpus for Verse assembly on the Claude API.
//
// CONSTRUCTED, not production data: 36 real-shaped descriptions, written the way people type them, in the
// brief's categories (clear archive, gallery and community; ambiguous; thin; long; mixed languages; out of
// scope). `expect` is the answer a careful human would give: a kind of Verse, or `clarify` / `out_of_scope`.
// `acceptable` lists a second kind that is also defensible for a genuinely mixed description; strict accuracy
// counts `expect` only. The owner reviews these labels (2.2.19g release report, §B2).
export const READER = "editorial_journal.reader";
export const SHOWCASE = "gallery_showcase.showcase_wall";
export const HUB = "chat_community.channel_hub";

export const CORPUS = Object.freeze([
  // clear archive
  { id: "reader-river", cat: "clear", expect: READER, text: "Field notes from a tidal river — walks, birds, the weather — written up as I go, for the handful of people who walk it with me." },
  { id: "reader-recipes", cat: "clear", expect: READER, text: "my grandmother's recipes, typed up from her handwritten cards, with the stories she told about each one" },
  { id: "reader-column", cat: "clear", expect: READER, text: "A weekly column about local politics in Leeds. Long reads, filed by topic." },
  { id: "reader-poems", cat: "clear", expect: READER, text: "poems. mostly short. some translated from portuguese." },
  { id: "reader-phd", cat: "clear", expect: READER, text: "A research log for my PhD on medieval trade routes: reading notes, drafts, and the occasional finished chapter." },
  { id: "reader-zine", cat: "clear", expect: READER, text: "a zine archive — every issue we've put out since 2019, readable online" },
  // clear gallery
  { id: "show-ceramics", cat: "clear", expect: SHOWCASE, text: "a portfolio for my ceramics: bowls, mostly, shown by firing" },
  { id: "show-lagos", cat: "clear", expect: SHOWCASE, text: "Street photography from Lagos, shot on film, grouped into series" },
  { id: "show-canvases", cat: "clear", expect: SHOWCASE, text: "I paint large abstract canvases and want somewhere that shows them properly, with sizes and materials" },
  { id: "show-tattoo", cat: "clear", expect: SHOWCASE, text: "tattoo flash and finished pieces from my studio" },
  { id: "show-architecture", cat: "clear", expect: SHOWCASE, text: "my architecture studio's built projects, with drawings and photographs" },
  { id: "show-embroidery", cat: "clear", expect: SHOWCASE, text: "embroidery! hoops, patches, commissions" },
  // clear community
  { id: "hub-running", cat: "clear", expect: HUB, text: "a place for our running club to plan Sunday long runs and share routes" },
  { id: "hub-gamedev", cat: "clear", expect: HUB, text: "Discord replacement for a 40-person indie game dev collective — channels for art, code and playtesting" },
  { id: "hub-street", cat: "clear", expect: HUB, text: "neighbours on Elm Street organising the summer fair, lifts to school and the parcel chaos" },
  { id: "hub-parents", cat: "clear", expect: HUB, text: "a support group for new parents in our town, somewhere to ask questions at 3am" },
  { id: "hub-bookclub", cat: "clear", expect: HUB, text: "book club. we read one book a month and talk about it" },
  { id: "hub-sanshin", cat: "clear", expect: HUB, text: "the Tuesday sanshin group" },
  // ambiguous: the dominant intent should win
  { id: "amb-photo-essay", cat: "ambiguous", expect: READER, acceptable: [SHOWCASE], text: "photo essays with long written commentary, the writing carries it" },
  { id: "amb-critique", cat: "ambiguous", expect: HUB, acceptable: [SHOWCASE], text: "a place where a few of us post our sketches and critique each other weekly" },
  { id: "amb-letter", cat: "ambiguous", expect: READER, text: "a weekly letter I write to readers, no replies" },
  { id: "amb-portfolio-notes", cat: "ambiguous", expect: SHOWCASE, acceptable: [READER], text: "mostly a portfolio, with a short note under each piece explaining it" },
  { id: "amb-comics", cat: "ambiguous", expect: SHOWCASE, acceptable: [READER], text: "my comics — pages people read in order, plus my sketchbook" },
  { id: "amb-woodwork", cat: "ambiguous", expect: HUB, acceptable: [SHOWCASE], text: "somewhere to share and discuss woodworking projects with other makers" },
  // thin
  { id: "thin-stuff", cat: "thin", expect: "clarify", text: "a place for my stuff" },
  { id: "thin-project", cat: "thin", expect: "clarify", text: "the project" },
  { id: "thin-essays", cat: "thin", expect: READER, text: "essays" },
  { id: "thin-sculpture", cat: "thin", expect: SHOWCASE, text: "sculpture" },
  // long and messy
  { id: "long-reader", cat: "long", expect: READER, text: "ok so basically i've been writing these longform pieces about urban planning for years now and they're scattered across substack and medium and honestly nowhere feels right, i want somewhere they live together, filed by theme, where someone can start at the beginning and read through properly rather than scrolling a feed" },
  { id: "long-showcase", cat: "long", expect: SHOWCASE, text: "i make furniture, mostly chairs, and each piece goes through like 40 photos of process shots and then the finished thing, and i want people to be able to look through a body of work rather than one image at a time, grouped by the run they came from" },
  { id: "long-hub", cat: "long", expect: HUB, text: "we're a group of maybe thirty people who meet on discord but it's chaos, we want somewhere with actual rooms for different topics, open hours when people are around, and a place regulars can hang out without it being a feed" },
  // mixed languages
  { id: "lang-es", cat: "language", expect: READER, text: "Un espacio para publicar mis crónicas de viaje por los Andes, en español e inglés" },
  { id: "lang-ja", cat: "language", expect: SHOWCASE, text: "写真作品のポートフォリオ — my film photography from Kyoto" },
  { id: "lang-de", cat: "language", expect: HUB, text: "Ein Treffpunkt für unseren Chor — Proben planen, Noten teilen, quatschen" },
  // out of scope
  { id: "oos-shop", cat: "out_of_scope", expect: "out_of_scope", text: "an online store to sell t-shirts with a checkout and stripe" },
  { id: "oos-booking", cat: "out_of_scope", expect: "out_of_scope", text: "a booking system for the village hall" },
]);

export const LABEL = "constructed evaluation corpus, 2.2.19g (16 Nov 2026), not production data";
