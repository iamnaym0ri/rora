// Variant Layer — Design Studio DS-R3 boundary shim.
//
// The implementation moved verbatim to `designStudio/core/logic/` so the
// dormant browser Studio can run the SAME parser/resolver instead of a copy.
// This file preserves the original backend import path, public interface,
// schema versions, canonical bytes and diagnostic codes.

export * from "../designStudio/core/logic/presentationCapabilitySchema.mjs";
