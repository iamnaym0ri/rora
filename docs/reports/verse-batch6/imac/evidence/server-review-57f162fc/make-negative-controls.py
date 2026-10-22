from pathlib import Path
import sys
head=Path(sys.argv[1]).resolve();base=Path(sys.argv[2]).resolve()
out=base/'review-probes-57fnegative';out.mkdir(exist_ok=True)
for name in ['verseB6ReaderCreateReplay','verseB6ChannelHistoryAndGrants','verseB6MainSeamMute','verseB6MainSeamMuteEdit']:
 s=(head/'backend-logic/tests'/(name+'.test.mjs')).read_text()
 for quote in ['"',"'"]:
  s=s.replace(quote+'../',quote+'../backend-logic/').replace(quote+'./helpers/',quote+'../backend-logic/tests/helpers/')
 (out/(name+'.test.mjs')).write_text(s)
