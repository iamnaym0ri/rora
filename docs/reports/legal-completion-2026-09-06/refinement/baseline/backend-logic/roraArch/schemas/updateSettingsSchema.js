import { z } from "zod";

// Settings endpoint accepts multiple payload shapes:
//   A) { section: "privacy", updates: {...} }
//   B) { sectionKey: patchObject }
//   C) { updates: { sectionKey: patchObject } }
// We validate that the body is a non-empty object; deeper validation
// is handled by mainSettingsSchema.js inside the service layer.
export const updateSettingsSchema = z.object({}).passthrough().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Request body must not be empty" },
);
