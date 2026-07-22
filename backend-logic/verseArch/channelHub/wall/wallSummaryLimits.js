export const CHANNEL_HUB_WALL_LIMITS = Object.freeze({
  DEFAULT_PAGE_SIZE: 24,
  MAX_PAGE_SIZE: 30,
  MAX_ROOMS: 50,
  MAX_CANDIDATE_CHANNELS: 500,
  // These caps stay within the current PostgREST max-row envelope so a count
  // mismatch is detected and failed closed instead of silently truncating.
  MAX_MESSAGE_SCAN: 1_000,
  MAX_PRESENCE_SCAN: 1_000,
  MAX_MEMBER_MINIS: 12,
  MAX_UNREAD_COUNT: 1_000_000,
  MAX_CURSOR_LENGTH: 1024,
  PRESENCE_WINDOW_SECONDS: 60,
});
