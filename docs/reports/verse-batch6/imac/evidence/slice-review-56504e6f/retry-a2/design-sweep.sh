#!/bin/zsh
set -eu
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-56504e6f/retry-a2
for spec in 'V1 night 100' 'V1 night 200' 'unbound daylight 100' 'unbound daylight 200' 'unbound night 100' 'unbound night 200'; do
 python3 "$E/studio.py" ${=spec}
done
