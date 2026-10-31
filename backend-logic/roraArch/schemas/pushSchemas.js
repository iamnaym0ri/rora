import { z } from "zod";

/**
 * Registration input.
 *
 * `installationId` is OPTIONAL and, when present, must be a uuid the server
 * minted earlier. There is deliberately no field for a user id or a handle:
 * the account comes from the session and nothing else, so no request body can
 * attach a device to, or detach it from, somebody else's account.
 *
 * `platform` is what the device says it is, and is cross-checked against the
 * token shape below. `provider`, `environment` and the app namespace are NOT
 * accepted from the client at all — they are the server's own configuration,
 * because a client that could name them could aim Rora's provider credentials
 * at an app it does not own.
 */
export const pushRegisterSchema = z.object({
  installationId: z.string().uuid().optional(),
  platform: z.enum(["ios", "android"]),
  // Bounded, printable, no whitespace or control bytes. An APNs token is hex;
  // an FCM registration token is a longer opaque string. Both are checked
  // again, per platform, in the service.
  token: z.string().min(32).max(4096).regex(/^[^\s\u0000-\u001f]+$/, "token contains whitespace or control characters"),
  // What this build can render (docs/mobile/phase8b-notification-contract-v2.md
  // §3). Optional and forgiving: a malformed value means "protocol 1", never a
  // failed registration, because a phone that cannot register gets no
  // notifications at all.
  capabilities: z.object({
    notifications: z.number().int().min(1).max(99).optional(),
  }).optional().catch(undefined),
  // PS-AGE-API-903: the device's IANA time zone for minor quiet hours. Forgiving
  // like capabilities (never a failed registration), but a malformed value is
  // an explicit null, so the registration records the zone as UNKNOWN instead
  // of keeping an older one (an unknown zone suppresses a minor's push).
  timeZone: z.string().max(64).optional().catch(null),
});

export const pushDetachSchema = z.object({
  installationId: z.string().uuid(),
});

/**
 * Preferences.
 *
 * `enabled` is the account-wide switch — the same shape the email digest uses,
 * because push is a CHANNEL and not a second set of category preferences.
 * `deviceEnabled` answers a different question the eight categories cannot
 * express: should THIS phone buzz. Both are optional so a client can change
 * one without restating the other.
 */
export const pushPreferencesSchema = z.object({
  enabled: z.boolean().optional(),
  installationId: z.string().uuid().optional(),
  deviceEnabled: z.boolean().optional(),
}).refine(
  (value) => value.enabled !== undefined || (value.installationId !== undefined && value.deviceEnabled !== undefined),
  { message: "Provide `enabled`, or both `installationId` and `deviceEnabled`." },
);

/** A tap. The event reference is the opaque value the payload carried. */
export const pushResolveSchema = z.object({
  installationId: z.string().uuid().optional(),
  tag: z.string().regex(/^[a-f0-9]{16,64}$/).optional(),
  eventId: z.union([z.string().regex(/^\d+$/), z.number().int().positive()]),
});
