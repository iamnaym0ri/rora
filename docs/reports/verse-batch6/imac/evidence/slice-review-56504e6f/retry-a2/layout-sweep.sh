#!/bin/zsh
set -eu
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-56504e6f/retry-a2
for spec in 'room daylight 100' 'room daylight 200' 'room night 100' 'room night 200' 'broad daylight 100' 'broad daylight 200' 'broad night 100' 'broad night 200'; do
 python3 "$E/layout.py" ${=spec}
done
