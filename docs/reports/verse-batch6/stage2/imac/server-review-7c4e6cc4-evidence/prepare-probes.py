"""Build independent review tests in the archived snapshot; never product files."""
from pathlib import Path
E=Path(__file__).resolve().parent
S=E.parents[5]/'.b6-builds/server review 7c4e6cc4/backend-logic'
source=(S/'tests/verseB6S2CommandPanelWritesPgProof.mjs').read_text()
anchor='  // The lifecycle fixtures, compared with what was just answered.'
assert source.count(anchor)==1
probe=(E/'independent-channel-probes.txt').read_text()
constraints=(E/'independent-channel-constraints.txt').read_text()
(S/'tests/imacFinalChannelFieldsPgProof.mjs').write_text(source.replace(anchor,probe+'\n'+anchor))
(S/'tests/imacFinalChannelConstrainedPgProof.mjs').write_text(source.replace(anchor,constraints+probe+'\n'+anchor))
