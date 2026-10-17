"""Isolated actual comments components; viewport events are synthetic, not a phone."""
from pathlib import Path
import runpy

here = Path(__file__).resolve().parent
runpy.run_path(str(here / 'prepare-create-regression.py'))
out = here.parents[3] / 'rora-frontend/output/playwright/main-batch4-comments'
s = (out / 'fixture.jsx').read_text(encoding='utf-8')
s = s.replace("import React, { useState }", "import React, { useRef, useState }")
s = s.replace("import axios from '../../../src/axios.jsx';", "import axios from '../../../src/axios.jsx';\nimport useKeyboardInset from '../../../src/main/mobile/useKeyboardInset.js';")
s = s.replace('function Fixture() {', 'function Fixture() {\n  const shellRef = useRef(null);\n  const { keyboardOpen } = useKeyboardInset({ targetRef: shellRef });')
s = s.replace('data-mobile-keyboard="closed"', 'ref={shellRef} data-mobile-keyboard={keyboardOpen ? "open" : "closed"}')
s = s.replace("'--mobile-safe-top': '44px'", "'--mobile-safe-top': '48px'")
s = s.replace("'--mobile-visible-height': '100dvh', '--mobile-visible-top': '0px', '--mobile-keyboard-inset': '0px', ", '')
s = s.replace('<button id="open"', '<div id="background" style={{height: "100%", overflow: "auto"}}><div style={{height: 1800}}><button id="open"')
s = s.replace('<MainCommentsSheet open=', '</div></div><MainCommentsSheet open=')
(out / 'caret-fixture.jsx').write_text(s, encoding='utf-8', newline='\n')
html = (out / 'index.html').read_text(encoding='utf-8').replace('./fixture.jsx', './caret-fixture.jsx')
(out / 'caret.html').write_text(html, encoding='utf-8', newline='\n')
print(out / 'caret.html')
