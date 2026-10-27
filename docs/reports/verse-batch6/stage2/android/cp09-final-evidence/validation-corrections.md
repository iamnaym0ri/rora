# Evidence validation corrections

These were validator assumptions, not product passes or failed product assertions renamed PASS.

- Favourite work IDs are serialized strings: the actual PUT is `workIds: ["9002"]`. The first receipt assertion expected a number. Corrected to the real payload and retained the independent post-write runtime GET requirement.
- Row23 exercised the full Channel access request page: its receipt is “Request submitted. The owner can review it in Channel access.” It also explicitly says no notification is sent. The first receipt assertion expected the separate action-sheet pending wording. Corrected the assertion to the exercised page; no UI was changed to make the test pass.
- Row59's request trace also includes the earlier member report. Report assertions select the exact `target_type` and new report ID, then require that report's fresh GET and rendered details. They do not count an unrelated earlier report as a duplicate resend.
- Reader Back test extraction initially did not normalize CRLF and included extra source. Corrected the harness extraction; old-source tests still fail 0/3 and successor tests pass3/3.

All original native captures/request logs remain. The substantive raw failures (old Studio/Reader Back, wrong report fixture target, launcher filter, replay admission and context-only archive refresh) are described in the main report with their successors.
