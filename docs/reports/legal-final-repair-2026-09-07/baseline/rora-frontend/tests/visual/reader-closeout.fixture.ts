// Reader closeout — shared deterministic content.
//
// A content module, not a spec: it extends the accepted Reader fixture with the
// scenarios this closeout has to certify (ten topics for the compact rail, the
// four discussion states, and short / multi-page / book-scale / hostile prose
// for the document page). It adds no routes and no second harness.

import { work } from "./reader-stabilization.fixture";

// ── Closeout content ───────────────────────────────────────────────────────
// Ten distinct topics, so the compact rail has something real to clip and
// scroll; a full discussion matrix; and book-scale prose for the document page.

const PARAGRAPH = [
  "Every archive keeps two kinds of memory: the record it publishes and the sources it can still point at, and the distance between those two is the only thing a reader can actually audit.",
  "The reading measure of a long paragraph is the clearest signal of whether a surface was designed for reading or for scanning, which is why this fixture carries genuinely long paragraphs rather than placeholder sentences that would never exercise the line length at any viewport at all.",
  "A working archive is not a feed. It does not reward returning every hour; it rewards returning with a question, and it keeps the shape of an answer stable long enough to be quoted.",
  "Marginalia is method: the note in the margin is the part of the reading that survives the reading, and an archive that discards it keeps only the conclusions and none of the work.",
];
function prose(paragraphs: number) {
  return Array.from({ length: paragraphs }, (_, i) => PARAGRAPH[i % PARAGRAPH.length]).join("\n\n");
}
export const SHORT_PROSE = prose(2);
export const MULTI_PAGE_PROSE = prose(14);
export const BOOK_PROSE = prose(48);
// A long uninterrupted token: it may never widen the page.
export const HOSTILE_PROSE = [
  "A source identifier follows and it must wrap rather than widen the page:",
  "urn:archive:".concat("x".repeat(220)),
  PARAGRAPH[0],
].join("\n\n");

function withDiscussion(base: ReturnType<typeof work>, total: number, preview: unknown[]) {
  return { ...base, discussion: { enabled: true, total, preview } };
}

const TOPICS = ["Papers", "Essays", "Notes", "Ledgers", "Letters", "Reviews", "Drafts", "Sources", "Reports", "Indexes"];

/** The canonical closeout catalog: ten topics + the four discussion states. */
export const CLOSEOUT_WORKS = [
  // discussion ENABLED with several eligible comments
  withDiscussion(
    work(9001, "Open Methods in Quiet Systems", "Papers", {
      featured: true, discussionEnabled: true, body: MULTI_PAGE_PROSE,
      resourceIds: ["res-pdf"], sourceLabel: "Working Paper, Vol. 2",
    }),
    5,
    [
      { id: "7001", text: "The footnotes make the method legible for the first time.", author: { subaccountId: "9002", displayName: "Reader Guest" } },
      { id: "7002", text: "Section three is the part worth arguing with.", author: { subaccountId: "9003", displayName: "Ada" } },
    ],
  ),
  // discussion ENABLED with exactly one safe root comment
  withDiscussion(
    work(9002, "Marginalia as Method", "Essays", { discussionEnabled: true, body: SHORT_PROSE, saved: true }),
    1,
    [{ id: "7010", text: "A careful first response.", author: { subaccountId: "9002", displayName: "Reader Guest" } }],
  ),
  // discussion ENABLED, zero comments — must render NO preview container
  withDiscussion(work(9003, "Notes Toward a Reference Shelf", "Notes", { discussionEnabled: true }), 0, []),
  // discussion DISABLED — must render no preview container either
  work(9004, "The Quiet Ledger", "Ledgers", { discussionEnabled: false }),
  ...TOPICS.slice(4).map((topic, index) =>
    work(9005 + index, `${topic} of the Working Group`, topic, {})),
];

