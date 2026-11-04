import { z } from "zod";
import { callSessionSchema } from "../schemas/callSessionSchema.js";

// Version 1 advertises the launch policy only. Client capability reports are
// untrusted diagnostics, never authority to enable a different encryption mode.
// There is deliberately no key/message field, storage, or environment switch.
export const callSetupRequestSchema = z.object({
  version: z.literal(1),
  encodedTransforms: z.boolean().nullable().optional().default(null),
  requiredMediaEncryption: z.enum(["transport", "e2ee"]).optional().default("transport"),
}).strict();

export const callTokenSchema = callSessionSchema.extend({
  setup: callSetupRequestSchema.optional(),
});

export function callSetupEnvelope(setup) {
  return {
    version: 1,
    mediaEncryption: "transport",
    e2eeEnabled: false,
    keyExchange: null,
    recording: false,
    clientCapabilities: {
      encodedTransforms: typeof setup?.encodedTransforms === "boolean" ? setup.encodedTransforms : null,
      source: "client_reported",
    },
  };
}
