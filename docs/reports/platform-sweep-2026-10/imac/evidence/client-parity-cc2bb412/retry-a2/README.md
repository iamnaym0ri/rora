# cc2bb412 iPhone review evidence

Read the parent client-parity-cc2bb412.md report before interpreting these files.

The signed app is ordinary, one in-place install. Screens01–07 and21–22 are ordinary Settings. Screens08–20 are isolated HTTP/native-mocked fixture renders with simulated frame insets, not native-safe-area certification. Actual native touch is logged; DOM file/text insertion is fixture setup. VoiceOver18–19 records visible focus/labels, not captured speech. Earlier voiceover-on/confirm files include failed OS-confirmation attempts; they do not establish successful activation by themselves.

**Retired harness:** final-preservation.json records a synchronous working-journal mismatch after fixture use. IndexedDB retained the original journal; normal application reload restored it exactly (final-restored-preservation.json). The loader now refuses execution. Do not reuse this approach on an owner phone until storage isolation is proved separately on a disposable device. No manual storage clear/overwrite was used.

The failed first source build lacked49 bound Git blobs; hydrated-inputs.json records the repair before the successful ordinary build. Source and build identities are in signed-build.json/source-identity.json/installed-assets.json. Full local build logs and private account captures remain under the ignored .b6-builds review directory; verification.json contains their hashes.

No release deployment, store archive, owner acceptance or live scanner proof is asserted.
