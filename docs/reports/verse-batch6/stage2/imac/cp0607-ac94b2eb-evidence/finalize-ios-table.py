from pathlib import Path
import subprocess,json,hashlib
E=Path(__file__).resolve().parent
p=E.parents[1]/'android/cp0607-setting-proof-table.md'
updates={
'Reader publish —':'S/F only; no new native publish/composer write proof. Full-host identity/curator return paths below do not certify this path. CP09 gap.',
'Archive display name —':'P2 actual full host: type name → PATCH422; not-saved receipt, editable draft retained → Cancel/dirty guard → discard synthetic edits → real panel. full-reader-identity-*; no success/persistence claim.',
'Archive description —':'P2 actual identity editor and combined config-refusal receipt observed. Description-specific input/write not exercised; success/partial remains I58/source and supplied D only.',
'Archive notes —':'P2 actual identity editor: typed note → PUT422, separate not-saved receipt, drafts kept → dirty guard/return. full-reader-identity-refused-receipts; no server persistence.',
'Curator name / bio / image —':'P2 actual name edit → PATCH422 + companion favourites503 → retained draft/dirty guard/return. CP07-IOS-CURATOR-01 P2: definite profile refusal becomes unconfirmed. Bio/image writes unobserved.',
'Curator favourite works —':'P2 companion PUT503 observed during name save; no picker/selection change or success claim. Retained draft; CP07-IOS-CURATOR-01 keeps refused vs uncertain gap. CP05 F/D carry.',
'Hub channel name —':'P2 actual full host CSS200 list→form(no keyboard)→native edit→internal scroll Save above open keyboard→1PATCH/freshRooms→Back saved name→edge index. full-hub-*. CP07-IOS-HUB-SCROLL-01 initial heading clipped. CSS100 component proof carries.',
'Hub landing keyboard —':'P2 actual full host CSS200 list and focused form keep keyboard closed; native tap opens it, outer0; field bottom297.75<=508; Save separately visible after internal scroll. full-hub-*; OS scale unchanged.',
'Showcase new work —':'P2 real composer entry with keyboard closed→Close editor and keep draft→real panel. full-showcase-new-work*. No publish write; HTTP proof gap remains.',
'Showcase statement —':'P2 actual editor native type→PATCH422→editable draft/refusal(no uncertain retry)→Close and keep draft→real panel. full-showcase-statement*. Generic Back inside composer; no success/fresh-read claim.',
'Showcase work title / statement / details —':'P2 real panel→Works→detail→Manage work→Edit work→close→detail→Works→edge Back→panel. full-showcase-work*. Existing editor reached; fields/save not mutated.',
'Showcase series label —':'P2 real panel→Series, frame label Back to Command Panel→native Back→panel. full-showcase-series*. Individual series detail/label write unobserved; D remains supplied.',
'Showcase featured work —':'P2 Manage work options rendered for synthetic featured item; no toggle. Works/detail/Back proof above. D feature authority/concurrency remains supplied.',
'Showcase materials / add material —':'P2 real panel Add material→existing Resources/Add link form→Back shelf; full-showcase-add-material*. No resource write here; CP05 resource P2 carries.',
'Recipe panel Back names —':'P2 actual Reader identity/curator settled dirty-guard closes return panel; Showcase editors return, Series/Works frame labels Back to Command Panel; detail Back precedes edge return. full-reader/full-showcase*. Other layout roots S equality, not repeated physical coverage.'
}
lines=[];counts={k:0 for k in updates}
for line in p.read_text().splitlines():
 if line.startswith('|'):
  cells=line.split('|')[1:-1]
  for key,val in updates.items():
   if cells[0].strip().startswith(key):cells[-1]=' '+val+' ';line='|'+'|'.join(cells)+'|';counts[key]+=1
 lines.append(line)
assert all(n==1 for n in counts.values()),counts
s='\n'.join(lines)+'\n';s=s.split('## iPhone review checkpoint')[0]
s+='''## iPhone review — 27 October 2026, completed direct retry

Independent iMac delta review of exact `ac94b2ebbb88e879a5bf508e0aac6e415204a1ff` from `755fc050`. All 72 iPhone cells retain the 587 original Android data cells. P2 is installed native input/rendering over isolated data; Inspector setup, injected responses and CSS scale remain I. Full-app Reader, Hub and Showcase journeys now supplement the component fixture. Hub uses the exact current compiled commandPanel contract over the existing synthetic CP00 dataset; the app host/native frame are unchanged.

CP05-IOS-01/02 and CP07-COMMENTS-STUCK-01 are reviewed/installed for the named fixture links. CP07-IOS-CURATOR-01 and CP07-IOS-HUB-SCROLL-01 are P2 reproduced findings for the release candidate, mapped to LG-R-recipe-03 and LG-C-recipe-01/UX-C-recipe-01. CP0607-LEGAL-EOL-01 is the canonical supplied P2 build finding. CP0607-IOS-PROOF-01 narrows to the unobserved per-setting links in this column: no blanket family or CP09 pass. Main projection chains, individual field writes/setup shortcuts, remaining tiers and OS scale are not promoted. CP0607-A16-HARNESS-01 remains Android's gap.

The phone's system text size was unchanged. Normal-range OS testing is now authorized for the scheduled CP09 turn; CSS200 is not that proof. The prior system prerequisites were resolved by the owner. Final ordinary installation and preservation are recorded in the [iMac review](../imac/cp0607-ac94b2eb-review.md) and [final receipt](../imac/cp0607-ac94b2eb-evidence/ios-install-receipt.json). No owner acceptance or batch closure.
'''
p.write_text(s)
original=subprocess.check_output(['git','show','ac94b2ebbb88e879a5bf508e0aac6e415204a1ff:docs/reports/verse-batch6/stage2/android/cp0607-setting-proof-table.md'],text=True)
def tables(t):return [[x.strip()for x in l.split('|')[1:-1]]for l in t.splitlines()if l.startswith('|')]
a=tables(original);b=tables(s);assert len(a)==len(b)
for old,new in zip(a,b):
 assert new[:-1]==old,(old,new)
assert sum(1 for x in b if not x[0].startswith('-'))==76 #72 rows +4 header
v={'client':'ac94b2ebbb88e879a5bf508e0aac6e415204a1ff','allOriginalCellsIncludingHeadersAndSeparatorsExact':True,'originalDataCells':587,'iosRows':72,'updatedRowsThisRetry':len(updates),'tableSha256':hashlib.sha256(p.read_bytes()).hexdigest()}
(E/'proof-table-integrity-final.json').write_text(json.dumps(v,indent=2)+'\n');print(v)
