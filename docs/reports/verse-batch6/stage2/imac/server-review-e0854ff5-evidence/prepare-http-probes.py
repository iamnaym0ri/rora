"""Install the final independent probe in the archived review tree only."""
from pathlib import Path
import shutil
r=Path(__file__).resolve().parents[6]
e=Path(__file__).resolve().parent
shutil.copy(e/'independent-http.test.mjs',r/'.b6-builds/server review e0854ff5/backend-logic/tests/imacResourceReplay.test.mjs')
