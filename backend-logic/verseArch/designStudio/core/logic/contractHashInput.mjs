// Variant Layer — Design Studio — neutral contract-hash input.
//
// The canonical byte string a Shape Contract hash is computed over, plus the
// algorithm identity and the stored-hash format. Only the digest itself needs
// Node's crypto, so it stays in the server package; everything here is pure and
// runs in the browser, which lets the dormant Studio verify the *shape* of a
// sealed snapshot without pulling a hashing implementation into the bundle.

import { canonicalizeShapeValue } from "./shapeContractCanonicalize.mjs";

export const CONTRACT_HASH_ALGORITHM = "sha256";
export const CONTRACT_HASH_PATTERN = /^sha256:[0-9a-f]{64}$/;

function withoutStoredHash(contract) {
  const identity = contract && contract.identity && typeof contract.identity === "object"
    ? { ...contract.identity }
    : {};
  delete identity.contractHash;
  return { ...contract, identity };
}

// Hashes every normalized normative field except the self-referential stored
// identity.contractHash field.
export function canonicalContractHashInput(contract) {
  return canonicalizeShapeValue(withoutStoredHash(contract));
}
