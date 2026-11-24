import { z } from "zod";
import { AI_SETUP_COPY_VERSION_PATTERN } from "../contracts/aiSetupConsent.js";

// POST /rora/main/verse-create/ai-consent (2.2.19z, #2679).
export const aiSetupConsentSchema = z.object({
  copyVersion: z.string().regex(AI_SETUP_COPY_VERSION_PATTERN, "copyVersion must match ^[a-z0-9-]{1,40}$"),
});
