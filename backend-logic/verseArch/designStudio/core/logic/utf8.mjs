// Variant Layer — Design Studio — neutral UTF-8 primitives.
//
// DS-R3 needs the DS-R1 parser, resolver and canonicalizer to run unchanged in
// a browser, and `Buffer` does not exist there. `TextEncoder` produces exactly
// the same UTF-8 byte sequence as `Buffer.from(value, "utf8")` in every engine
// this repository targets, so ordering, capacity limits, canonical bytes and
// therefore contract hashes are byte-identical to the Node-only original.
//
// One encoder instance is reused: it is stateless and allocation here would be
// the hot path of every canonical sort.

const ENCODER = new TextEncoder();

export function utf8Bytes(value) {
  return ENCODER.encode(String(value));
}

export function utf8ByteLength(value) {
  return ENCODER.encode(String(value)).length;
}

// Mirrors `Buffer.compare`: lexicographic over unsigned bytes, shorter prefix
// sorts first, and the result is normalised to -1 / 0 / 1.
export function compareUtf8Bytes(a, b) {
  const left = utf8Bytes(a);
  const right = utf8Bytes(b);
  const shared = Math.min(left.length, right.length);
  for (let index = 0; index < shared; index += 1) {
    if (left[index] !== right[index]) return left[index] < right[index] ? -1 : 1;
  }
  if (left.length === right.length) return 0;
  return left.length < right.length ? -1 : 1;
}
