// The assembly screen's steps, what each one says, and how far along each one and the whole assembly are.
//
// Release 2.2.19e: the steps were paced from measured timings. Release 2.2.19g (owner, 16 Nov: "show more data
// such as which step its on in sentence long userfriendly description ... the overall progress bar should also be
// error aware"): the server reports each step as it happens (GET /verses/generate/progress/:assemblyId) with a
// plain sentence naming what it is doing for THIS Verse, and how the run is going. When a server does not report
// (an older one, or a progress read that failed), the screen falls back to the paced clock below, which keeps the
// old doctrine: a description the assembler cannot build from is refused by its FIRST call (measured 3.2 s and
// 5.9 s), so nothing claims to be building before 7 s.

export const ASSEMBLY_STEPS = Object.freeze([
  {
    key: "understanding",
    label: "Understanding your Verse",
    detail: ({ name }) => `Reading your description to work out what ${name} is for and who it's for.`,
    doneDetail: "Understood what your Verse is for.",
    start: 0,
    expectMs: 6000,
    weight: 16,
  },
  {
    key: "choosing",
    label: "Choosing the kind of Verse",
    detail: () => "Matching it to what Rora can build: a reading archive, a gallery or a community with channels.",
    doneDetail: "Picked the kind of Verse that suits it.",
    start: 900,
    expectMs: 6000,
    weight: 12,
  },
  {
    key: "designing",
    label: "Designing the layout and look",
    detail: () => "Picking the layout, type and colours that suit it, and checking your words stay easy to read.",
    doneDetail: "Chose its layout and look.",
    start: 7000,
    expectMs: 7000,
    weight: 18,
  },
  {
    key: "writing",
    label: "Writing your sections",
    detail: ({ name }) => `Naming the sections ${name} starts with and writing what each one is for.`,
    doneDetail: "Wrote its sections.",
    start: 13000,
    expectMs: 8000,
    weight: 22,
  },
  {
    key: "building",
    label: "Building your Verse",
    detail: ({ name, slug }) => (slug ? `Putting ${name} together at /verse/${slug}.` : `Putting ${name} together.`),
    doneDetail: "Built your Verse.",
    start: 18000,
    expectMs: 8000,
    weight: 18,
  },
  {
    key: "attaching",
    label: "Attaching your images",
    detail: () => "Checking your images and placing the hero, background and banner.",
    doneDetail: "Placed your images.",
    start: 24000,
    expectMs: 6000,
    weight: 6,
    imagesOnly: true,
  },
  {
    key: "finishing",
    label: "Final checks",
    detail: () => "Making sure everything is in place and ready to open.",
    doneDetail: "Everything is ready.",
    start: 26000,
    expectMs: 8000,
    weight: 8,
  },
]);

export const UPLOAD_STEP = Object.freeze({
  key: "upload",
  label: "Sending your images",
  detail: () => "Uploading the images you chose so they can be checked and placed.",
  doneDetail: "Your images arrived.",
  weight: 10,
});

export const HEALTH = Object.freeze({ OK: "ok", SLOW: "slow", RETRYING: "retrying", FAILED: "failed", DONE: "done" });

// A running step creeps toward, and never reaches, its end until it is reported done.
const RUNNING_CAP = 0.92;
const OVERALL_CAP = 0.97;
const SLOW_AFTER_MS = 45_000;

function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function creep(elapsedMs, expectMs) {
  if (elapsedMs <= 0) return 0;
  return Math.min(RUNNING_CAP, 1 - Math.exp(-elapsedMs / Math.max(1000, expectMs)));
}

function serverStep(server, key) {
  return Array.isArray(server?.steps) ? server.steps.find((step) => step?.key === key) || null : null;
}

/**
 * @param {object} input
 * @param {number} input.serverMs     time since the request finished sending (0 while images still go up)
 * @param {number|null} input.uploadFraction  0..1 while images upload, 1 once sent, null without images
 * @param {boolean} input.hasImages
 * @param {"working"|"checking"|"done"|"failed"} input.phase
 * @param {object|null} input.server  the latest progress report, or null
 * @param {number} input.now          Date.now(), for a reported step's own clock
 * @param {{name:string, slug:string}} input.context  for the sentences
 * @param {string|null} input.failedKey  the step a failure belongs to, when known
 */
export function assemblyProgress({
  serverMs = 0, uploadFraction = null, hasImages = false, phase = "working",
  server = null, now = Date.now(), context = { name: "your Verse", slug: "" }, failedKey = null,
} = {}) {
  const done = phase === "done";
  const failed = phase === "failed";
  const uploading = uploadFraction !== null && clamp01(uploadFraction) < 1;
  const reported = Boolean(server && Array.isArray(server.steps) && server.steps.length);
  const ctx = { name: context?.name || "your Verse", slug: context?.slug || "" };
  const definitions = ASSEMBLY_STEPS.filter((step) => !step.imagesOnly || hasImages);
  const steps = [];

  if (uploadFraction !== null) {
    const progress = done ? 1 : clamp01(uploadFraction);
    const state = progress >= 1 ? "done" : failed && failedKey === "upload" ? "failed" : "active";
    steps.push({ ...UPLOAD_STEP, detailText: state === "done" ? UPLOAD_STEP.doneDetail : UPLOAD_STEP.detail(ctx), progress, state });
  }

  definitions.forEach((step, index) => {
    const next = definitions[index + 1];
    let progress = 0;
    let state = "pending";
    let detailText = step.detail(ctx);
    if (done) {
      progress = 1;
      state = "done";
    } else if (reported) {
      const report = serverStep(server, step.key);
      const reportedState = report?.state;
      if (reportedState === "done") {
        progress = 1;
        state = "done";
      } else if (reportedState === "active" || reportedState === "retrying") {
        state = reportedState;
        const since = Number(report.startedAt) ? now - Number(report.startedAt) : serverMs - step.start;
        progress = creep(since, step.expectMs);
      } else if (reportedState === "failed") {
        state = "failed";
        progress = clamp01(report.progress ?? 0.5);
      } else if (reportedState === "skipped") {
        state = "skipped";
        progress = 1;
      }
      if (typeof report?.detail === "string" && report.detail.trim()) detailText = report.detail.trim();
    } else if (!uploading && serverMs >= step.start) {
      if (next && serverMs >= next.start) {
        progress = 1;
        state = "done";
      } else {
        state = "active";
        progress = next
          ? clamp01((serverMs - step.start) / (next.start - step.start))
          : creep(serverMs - step.start, step.expectMs);
      }
    }
    if (state === "done" && !(reported && serverStep(server, step.key)?.detail)) detailText = step.doneDetail;
    steps.push({ ...step, progress, state, detailText });
  });

  if (failed) {
    // The step that failed: the one the server named, else the one that was running. Later steps never started.
    const target = steps.find((step) => step.key === failedKey)
      || steps.find((step) => step.state === "active" || step.state === "retrying")
      || steps.find((step) => step.state === "pending");
    if (target) {
      target.state = "failed";
      if (!target.progress) target.progress = 0.5;
      const at = steps.indexOf(target);
      steps.forEach((step, index) => {
        // A report can lag the failure by a moment: anything before the failed
        // step got that far, anything after it never started.
        if (index < at && (step.state === "active" || step.state === "retrying")) { step.state = "done"; step.progress = 1; }
        if (index > at && step.state !== "done") { step.state = "pending"; step.progress = 0; }
      });
    }
  }

  const total = steps.reduce((sum, step) => sum + step.weight, 0);
  const reached = steps.reduce((sum, step) => sum + step.weight * (step.state === "skipped" ? 1 : step.progress), 0);
  const overall = done ? 1 : Math.min(OVERALL_CAP, total ? reached / total : 0);
  const activeIndex = steps.findIndex((step) => step.state === "active" || step.state === "retrying");

  let health = HEALTH.OK;
  if (done) health = HEALTH.DONE;
  else if (failed) health = HEALTH.FAILED;
  else if (server?.health === HEALTH.RETRYING || steps.some((step) => step.state === "retrying")) health = HEALTH.RETRYING;
  else if (server?.health === HEALTH.SLOW || serverMs >= SLOW_AFTER_MS || phase === "checking") health = HEALTH.SLOW;

  return { steps, overall, activeIndex, health };
}

/** "0:07", "1:32". */
export function assemblyClock(ms) {
  const seconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * The status line beside the overall bar: how the run is going, in one plain sentence. A server notice (for
 * example "One step took longer than usual, so Rora is trying it again.") wins while the run is going.
 */
export function assemblyStatus({ health, serverMs = 0, uploading = false, hasImages = false, checking = false, notice = null }) {
  if (health === HEALTH.DONE) return { tone: "done", title: "All done", text: "Opening your Verse's summary." };
  if (health === HEALTH.FAILED) return { tone: "failed", title: "Assembly stopped", text: "" };
  if (checking) return { tone: "slow", title: "Checking on your Verse", text: "The connection dropped before Rora could confirm your Verse. Checking whether it finished." };
  if (health === HEALTH.RETRYING) return { tone: "slow", title: "Trying a step again", text: notice || "One step didn't come back right, so Rora is trying it again. This sometimes happens." };
  if (uploading) return { tone: "ok", title: "Sending your images", text: "Assembly starts as soon as they arrive." };
  if (health === HEALTH.SLOW) {
    return serverMs >= 90_000
      ? { tone: "slow", title: "Still building", text: notice || "This is taking longer than usual, but it's still going." }
      : { tone: "slow", title: "Taking a little longer", text: notice || "Rora is still working on it." };
  }
  return { tone: "ok", title: "Everything's going well", text: notice || (hasImages ? "This usually takes under a minute once your images arrive." : "This usually takes under a minute.") };
}

/** "2.1 MB of 4.8 MB" for the upload step. */
export function uploadAmount(loaded, total) {
  const mb = (bytes) => {
    const value = Math.max(0, Number(bytes) || 0) / (1024 * 1024);
    return value >= 10 ? value.toFixed(0) : value.toFixed(1);
  };
  if (!Number(total)) return "";
  return `${mb(Math.min(loaded, total))} MB of ${mb(total)} MB`;
}
