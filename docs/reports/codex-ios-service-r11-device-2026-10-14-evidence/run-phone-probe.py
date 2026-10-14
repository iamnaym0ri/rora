"""Run a bounded inspector probe and retain its result; never installs or sends."""
import os
import pathlib
import subprocess
import sys

base = pathlib.Path(__file__).parent
name = sys.argv[1]
result = subprocess.run(
    ['/Users/josh/.cache/rora-ios-tooling/wi', (base / (name + '.js')).read_text()],
    env={**os.environ, 'WI_WAIT': '40', 'WI_TOTAL': '45'},
    capture_output=True, text=True, timeout=50,
)
(base / (name + '.json')).write_text(result.stdout)
(base / (name + '.stderr.txt')).write_text(result.stderr)
print(result.stdout)
sys.exit(result.returncode)
