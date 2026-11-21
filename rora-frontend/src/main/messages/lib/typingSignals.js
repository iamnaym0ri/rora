// Release 2.2.19q (list 01 item 6): the typing indicator's rules, kept free of
// imports so they can be tested on their own (useThreadTyping.js).
export const TYPING_SEND_EVERY_MS = 3000;
export const TYPING_DEFAULT_EXPIRY_MS = 6000;
export const TYPING_MAX_EXPIRY_MS = 10000;

export function typingLabel(typers) {
  const names = (typers || []).map((row) => String(row.displayName || "").trim() || "Someone");
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} is typing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
  return `${names[0]}, ${names[1]} and others are typing`;
}
