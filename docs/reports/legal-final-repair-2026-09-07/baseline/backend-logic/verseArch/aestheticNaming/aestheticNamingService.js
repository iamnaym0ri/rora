const AESTHETIC_IMAGE_NAMING_RELEASED = false;
/**
 * Naming an emergent aesthetic.
 *
 * ─── What this replaces ─────────────────────────────────────────────────────
 *
 * The builder's naming chain has three rungs, and until now only the last one
 * ever fired. It calls `NAME_API_URL` (unset), falls back to deriving a name
 * from the cluster's keyword vector (empty, because curated seed assets carry
 * no captions or tags), and lands on the literal
 * `New vibe near <nearest canonical>`. Twenty-one of twenty-three emergents
 * were called "New vibe near alt" — not because those clusters resembled
 * `alt`, but because `alt` is the most common label in the corpus.
 *
 * This is the first rung, finally implemented.
 *
 * ─── Why the model sees an image ────────────────────────────────────────────
 *
 * A cluster is a region of CLIP space. Its captions are frequently absent and
 * its nearest canonical is, by construction, the thing it is NOT (a cluster
 * only becomes emergent when it fails the novelty threshold against every
 * canonical). The one honest description of the cluster is a representative
 * image, so that is what gets sent. The nearest canonicals go along as
 * NEGATIVE context — "it sits near these and is not any of them" — which is
 * the distinction the placeholder name collapsed.
 *
 * ─── Failure is not an error ────────────────────────────────────────────────
 *
 * Every failure path returns null and the builder keeps its existing fallback.
 * A naming outage must never cost a run its discovery: an aesthetic with a
 * placeholder name is recoverable on the next pass, an aesthetic that was
 * never recorded is not.
 */
import { logger } from "../../shared/logger.js";
import {
  invoke,
  WORKLOAD,
  CALL_ROLE,
  textPart,
  imageUrlPart,
  isWorkloadProviderConfigured,
} from "../../intelligenceArch/index.mjs";

/** Names are worn by users. Keep them short enough to be a label, not a sentence. */
export const NAME_MAX = 32;
export const SUBTITLE_MAX = 120;
export const TAG_MAX = 24;
export const TAGS_MAX_COUNT = 8;

const NAMING_SCHEMA = {
  type: "object",
  required: ["title", "subtitle", "tags"],
  additionalProperties: false,
  properties: {
    title: {
      type: "string",
      description:
        "The aesthetic's name. One to three words, lowercase unless a proper noun. "
        + "It should read like something a person would actually call a look — 'wired romantic', "
        + "'rust bloom', 'chrome pastoral'. Never a sentence, never 'new', never 'vibe', "
        + "never the word 'aesthetic', and never a restatement of a nearby canonical.",
    },
    subtitle: {
      type: "string",
      description:
        "One sentence describing what someone would SEE in this aesthetic — materials, palette, "
        + "light, subject matter. Concrete and visual. No marketing language, no 'this aesthetic is'. "
        // The budget is stated because the service truncates at it. Without
        // this the model wrote past 120 characters and the subtitle shipped
        // cut off mid-clause.
        + `Keep it under ${SUBTITLE_MAX} characters — it is displayed in full and is not shortened for you.`,
    },
    tags: {
      type: "array",
      // NO ARRAY BOUNDS. Anthropic's structured-output schema accepts only 0
      // or 1 for `minItems` and rejects `maxItems` outright:
      //
      //   "For 'array' type, 'minItems' values other than 0 or 1 are not supported"
      //   "For 'array' type, property 'maxItems' is not supported"
      //
      // Both answer a bare 400, and `modelProvider` maps every 400 to
      // "temporarily unavailable" — so a bounded array here surfaced as a
      // naming call that silently fell back to the placeholder forever, which
      // is indistinguishable from the bug this file exists to fix.
      //
      // The count is requested in the description and enforced in code below,
      // which is where it had to be enforced anyway: a schema cannot make a
      // model produce eight GOOD tags, only eight tags.
      minItems: 1,
      items: { type: "string" },
      description:
        "Three to eight lowercase single words or short compounds a person might search for. "
        + "Concrete visual attributes, not abstractions.",
    },
  },
};

const SYSTEM_PROMPT = [
  "You name visual aesthetics for a social platform where people organise around looks.",
  "",
  "You are shown one representative image from a cluster of images that a vision model",
  "grouped together, plus the names of existing aesthetics the cluster sits NEAR but is",
  "measurably distinct from.",
  "",
  "Your job is to name what makes this cluster ITSELF, not what makes it adjacent to the",
  "neighbours. The neighbours are given so you can avoid them: if your name would apply",
  "equally well to a listed neighbour, it is the wrong name.",
  "",
  "Names people actually use are concrete and sensory. They borrow from materials, weather,",
  "eras, places and textures. They are not descriptions and they are not compliments.",
  "Avoid: 'new', 'vibe', 'aesthetic', 'core' as a lazy suffix, 'modern', 'unique', 'style'.",
].join("\n");

function clean(value, max) {
  const text = String(value == null ? "" : value).trim().replace(/\s+/g, " ");
  if (!text) return "";
  if (text.length <= max) return text;
  // Cut on a word boundary. The hard slice this replaces shipped a live
  // subtitle reading "...lone figures framed by pools of color and" — a
  // user-visible sentence stopped mid-clause, because the model was never told
  // a budget and the service chopped whatever came back at exactly `max`.
  // The schema now states the budget, so this path is the fallback rather than
  // the norm; when it does run it should still read as finished text.
  const slice = text.slice(0, max);
  const lastSpace = slice.lastIndexOf(" ");
  // A single token longer than the budget has no boundary to cut on — take the
  // hard slice rather than returning nothing.
  const cut = lastSpace > Math.floor(max * 0.6) ? slice.slice(0, lastSpace) : slice;
  return cut.replace(/[\s,;:.\-—]+$/, "").trim();
}

/**
 * Reject a name that is only a restatement of a neighbour.
 *
 * The failure this guards is subtle and was the whole problem before: a name
 * that carries a neighbour's word ("alt something", "soft girl adjacent") is
 * the placeholder wearing a costume. It is not worth a retry — the fallback
 * is honest about being a placeholder, and a bad name is worse than an
 * obviously provisional one because nobody goes back to fix it.
 */
function namesANeighbour(title, nearestCanonical) {
  const words = new Set(
    String(title || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2),
  );
  if (words.size === 0) return true;
  for (const neighbour of nearestCanonical || []) {
    const key = String(neighbour?.seed_key || neighbour?.title || "").toLowerCase();
    for (const part of key.split(/[^a-z0-9]+/)) {
      if (part.length > 2 && words.has(part)) return true;
    }
  }
  return false;
}

/**
 * @param {object} input
 * @param {string} input.imageUrl           A representative image of the cluster.
 * @param {string[]} [input.captions]       Sample captions, often empty.
 * @param {Array<{seed_key: string, title?: string, sim?: number}>} [input.nearestCanonical]
 * @param {number} [input.clusterSize]
 * @returns {Promise<{title: string, subtitle: string, tags: string[]} | null>}
 */
export async function nameEmergentAesthetic({
  imageUrl,
  captions = [],
  nearestCanonical = [],
  clusterSize = null,
}) {
  // Configuration is a question about the provider THIS WORKLOAD routes to, not
  // about one vendor's key. The old call asked "does Anthropic have a key" on
  // behalf of all three workloads, which becomes the wrong question the moment
  // two providers are in play. This service never learns which vendor answered.
  // Contained at both this entry and the provider boundary. Cached samples
  // must not resurrect an unsupported transfer through another caller.
  if (AESTHETIC_IMAGE_NAMING_RELEASED !== true) return null;
  if (!isWorkloadProviderConfigured(WORKLOAD.AESTHETIC_NAMING)) return null;
  if (!imageUrl || !/^https?:\/\//i.test(String(imageUrl))) return null;

  const neighbours = (nearestCanonical || [])
    .slice(0, 5)
    .map((n) => {
      const name = String(n?.title || n?.seed_key || "").trim();
      const sim = Number(n?.sim);
      return Number.isFinite(sim) ? `${name} (${sim.toFixed(2)})` : name;
    })
    .filter(Boolean);

  const captionLines = (captions || [])
    .map((c) => String(c || "").trim())
    .filter(Boolean)
    .slice(0, 10);

  const userPrompt = [
    clusterSize ? `Cluster size: ${clusterSize} images grouped together.` : null,
    neighbours.length
      ? `Sits near, and must be distinct from: ${neighbours.join(", ")}`
      : "No nearby existing aesthetics — this is unclaimed territory.",
    captionLines.length
      ? `Captions from the cluster:\n${captionLines.map((c) => `  - ${c}`).join("\n")}`
      : "The cluster has no captions. Name it from the image alone.",
  ].filter(Boolean).join("\n\n");

  try {
    // Neutral ordered parts. This service no longer builds a vendor's wire
    // object: it says "an image, then this text" and the adapter decides what
    // that looks like on the wire. The image is still a real content part
    // rather than a URL in the prose — a URL in prose is a string the model
    // reads and cannot open, which would name the cluster from the neighbour
    // list alone: the exact "near alt" failure this replaces, arrived at more
    // expensively.
    const { parsed } = await invoke({
      workload: WORKLOAD.AESTHETIC_NAMING,
      callRole: CALL_ROLE.NAME,
      instructions: SYSTEM_PROMPT,
      content: [imageUrlPart(String(imageUrl)), textPart(userPrompt)],
      schema: NAMING_SCHEMA,
      // Naming is a short, bounded judgement over a closed shape. The routing
      // policy resolves that to a fast tier; this service does not name a model.
      reasoning: "low",
      maxOutputTokens: 400,
      run: { runId: null },
    });

    const title = clean(parsed?.title, NAME_MAX);
    if (!title) return null;
    if (namesANeighbour(title, nearestCanonical)) {
      logger.info(
        { title, neighbours },
        "Naming rejected: the proposed name restates a neighbouring aesthetic",
      );
      return null;
    }

    const tags = Array.isArray(parsed?.tags)
      ? [...new Set(parsed.tags.map((t) => clean(t, TAG_MAX).toLowerCase()).filter(Boolean))]
        .slice(0, TAGS_MAX_COUNT)
      : [];

    return {
      title,
      subtitle: clean(parsed?.subtitle, SUBTITLE_MAX),
      tags,
    };
  } catch (err) {
    logger.warn(
      { err: String(err?.message || err), context: "aestheticNaming" },
      "Aesthetic naming call failed; the builder keeps its fallback name",
    );
    return null;
  }
}
