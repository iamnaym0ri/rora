import { z } from "zod";
import { ONBOARDING_ACTIONS, ONBOARDING_TASK_KEYS } from "../contracts/onboarding.js";

const RUN_ACTIONS = new Set(["start", "step", "skip", "complete"]);
const STEP_ACTIONS = new Set(["start", "step"]);

// PATCH /rora/main/onboarding — one thing that happened in the tutorial.
// Strict: an unknown key is a 400, never silently stored.
export const onboardingUpdateSchema = z.object({
  action: z.enum(ONBOARDING_ACTIONS),
  runId: z.string().regex(/^[a-z0-9][a-z0-9-]{7,63}$/i).optional(),
  stepId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/).optional(),
  // The first steps a celebration was shown for (or the silent baseline).
  taskKeys: z.array(z.enum(ONBOARDING_TASK_KEYS)).max(ONBOARDING_TASK_KEYS.length).optional(),
}).strict().superRefine((body, ctx) => {
  if (body.action === "acknowledge-tasks" && !Array.isArray(body.taskKeys)) {
    ctx.addIssue({ code: "custom", path: ["taskKeys"], message: "acknowledge-tasks needs the steps it acknowledges (an empty list takes the baseline)" });
  }
  if (RUN_ACTIONS.has(body.action) && !body.runId) {
    ctx.addIssue({ code: "custom", path: ["runId"], message: `${body.action} needs the tour run it belongs to` });
  }
  if (STEP_ACTIONS.has(body.action) && !body.stepId) {
    ctx.addIssue({ code: "custom", path: ["stepId"], message: `${body.action} needs a step` });
  }
});
