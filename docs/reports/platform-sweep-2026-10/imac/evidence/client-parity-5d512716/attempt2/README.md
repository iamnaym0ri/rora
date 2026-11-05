# Final client parity evidence — 5d512716

Source/fixture proofs use the exact client source. To reproduce the two isolated
findings, use Node 22 and pass the path to its `rora-frontend` directory:

```sh
node legacy-api-probe.mjs /absolute/path/to/candidate/rora-frontend
node delayed-author-probe.mjs /absolute/path/to/candidate/rora-frontend
```

The candidate's locked dependencies are needed for TypeScript extraction in the
second probe. Both use synthetic dependencies only; neither sends HTTP or drives
the phone. The first asserts the observed compatibility failure, the second the
pending author-presentation gap. Their assertions passing confirms the defects.
The imported product files remain unchanged.

`focused-tests.txt` records the separate 96 passing candidate tests.
`ci-fresh.json` records fresh job reads; exact-head association comes from the
hash-verified Android artifact in the parent evidence directory.
`build-install.json`, `signed-build.json`, `installed-all-assets.json` establish
one development build/install and its content identity. Do not repeat them.
`source-identity.json` includes the three path-filter false mismatches and exact
raw-byte corrections; all 2821 source/native blobs match.

`preservation.json` and `social-reversal.json` contain hashes, counts and the one
permitted send/delete receipt. Original drafts and pending operations remain.
`universal-links.json`, `search-keyboard.json` and `accessibility.json` distinguish
native input from read-only Inspector data and state physical proof limits.
`scope-and-limits.json` lists open cases. Raw frames remain local because they
include unrelated/private content; `private-frame-manifest.json` records hashes.
No phone frame or private message body from existing content is published here.
