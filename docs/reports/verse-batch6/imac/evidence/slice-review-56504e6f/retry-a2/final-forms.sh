set -e
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-56504e6f/retry-a2
python3 "$E/creator.py"
python3 "$E/secondary.py"
python3 "$E/clean-room-home.py"
