// Release 2.2.19e (owner: "they still dont know whats going on or the progres of each"): the assembly screen's steps,
// what each one says, and how far along each one and the whole assembly are.
//
// What is measured and what is paced. Sending images is measured: the browser reports every byte it uploads. The
// assembly itself is one request, so the server's steps are paced from their measured timings (the same clock the
// screen has always used) and are never shown finished early: the last step creeps toward, and never reaches, its end
// until the server answers, and the overall bar stops short of 100% until then too.
//
// The step starts keep the old doctrine: a description the assembler cannot build from is refused by its FIRST call
// (measured 3.2 s and 5.9 s), so nothing claims to be building before 7 s. A refusal therefore always arrives while
// the screen still says the kind of Verse is being chosen, which is the truth.

export const ASSEMBLY_STEPS = Object.freeze([
  {
    key: "reading",
    label: "Understanding what your Verse is for",
    detail: "Reading your description for what the Verse is for, who it is for and what will fill it.",
    doneDetail: "Read what your Verse is for.",
    start: 0,
    weight: 6,
  },
  {
    key: "kind",
    label: "Choosing the kind of Verse",
    detail: "Matching it to a kind Rora can build, like a reading archive, a gallery or a community with channels.",
    doneDetail: "Picked the kind of Verse that suits it.",
    start: 900,
    weight: 20,
  },
  {
    key: "shape",
    label: "Fitting the right blocks together",
    detail: "Picking the sections your Verse starts with and the order they sit in.",
    doneDetail: "Chose the sections it starts with.",
    start: 7000,
    weight: 17,
  },
  {
    key: "framing",
    label: "Applying the layout and finish",
    detail: "Setting the layout, type and colours, then checking your words stay easy to read.",
    doneDetail: "Set its layout and look.",
    start: 13000,
    weight: 13,
  },
  {
    key: "building",
    label: "Assembling your Verse",
    detail: "Creating your Verse at its address and setting up its first blocks.",
    doneDetail: "Built your Verse.",
    start: 18000,
    weight: 44,
  },
]);

export const UPLOAD_STEP = Object.freeze({
  key: "upload",
  label: "Sending your images",
  detail: "Uploading the images you chose so they can be checked and placed.",
  doneDetail: "Your images arrived.",
  weight: 14,
});

// The last step has no next step to end it, so it approaches its end: about 63% after 20 s, 92% after 50 s.
const LAST_STEP_SETTLE_MS = 20_000;
const LAST_STEP_CAP = 0.95;
const OVERALL_CAP = 0.97;

function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

/**
 * @param {object} input
 * @param {number} input.serverMs  time since the request finished sending (0 while images are still going up)
 * @param {number|null} input.uploadFraction  0..1 while images upload, 1 once sent, null when there are no images
 * @param {boolean} input.done  the server answered with a Verse
 * @returns {{ steps: Array<object>, overall: number, activeIndex: number }}
 */
export function assemblyProgress({ serverMs = 0, uploadFraction = null, done = false } = {}) {
  const steps = [];
  const uploading = uploadFraction !== null && clamp01(uploadFraction) < 1;
  if (uploadFraction !== null) {
    const progress = done ? 1 : clamp01(uploadFraction);
    steps.push({ ...UPLOAD_STEP, progress, state: progress >= 1 ? "done" : "active" });
  }
  ASSEMBLY_STEPS.forEach((step, index) => {
    const next = ASSEMBLY_STEPS[index + 1];
    let progress = 0;
    let state = "pending";
    if (done) {
      progress = 1;
      state = "done";
    } else if (!uploading && serverMs >= step.start) {
      if (next && serverMs >= next.start) {
        progress = 1;
        state = "done";
      } else {
        state = "active";
        progress = next
          ? clamp01((serverMs - step.start) / (next.start - step.start))
          : Math.min(LAST_STEP_CAP, 1 - Math.exp(-(serverMs - step.start) / LAST_STEP_SETTLE_MS));
      }
    }
    steps.push({ ...step, progress, state });
  });
  const total = steps.reduce((sum, step) => sum + step.weight, 0);
  const reached = steps.reduce((sum, step) => sum + step.weight * step.progress, 0);
  const overall = done ? 1 : Math.min(OVERALL_CAP, total ? reached / total : 0);
  const activeIndex = steps.findIndex((step) => step.state === "active");
  return { steps, overall, activeIndex };
}

/** "0:07", "1:32". */
export function assemblyClock(ms) {
  const seconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The plain line under the overall bar: what to expect, and an honest word when it runs long. */
export function assemblyExpectation({ serverMs = 0, uploading = false, hasImages = false, checking = false } = {}) {
  if (checking) return "The connection dropped before Rora could confirm your Verse. Checking whether it finished.";
  if (uploading) return "Sending your images first. Assembly starts as soon as they arrive.";
  if (serverMs >= 90_000) return "Still building. Busy moments and larger images can slow this down.";
  if (serverMs >= 45_000) return "Taking a little longer than usual. Rora is still building it.";
  return hasImages ? "This usually takes under a minute once your images arrive." : "This usually takes under a minute.";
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
