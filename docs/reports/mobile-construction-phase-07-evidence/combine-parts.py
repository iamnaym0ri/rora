import re, pathlib

ROOT = pathlib.Path('.')

# (source path, original directory, Part label, Part title)
PARTS = [
    ('docs/reports/mobile-construction-phase-07.md', 'reports', 'I',   'Implementation report'),
    ('docs/mobile/phase7-recovery-contract.md',      'mobile',  'II',  'Push recovery: coverage and limits'),
    ('docs/mobile/phase7-release-manifest.md',       'mobile',  'III', 'Release manifest and deployment contract'),
    ('docs/mobile/phase7-data-and-disclosures.md',   'mobile',  'IV',  'Data, SDKs and store disclosures'),
    ('docs/mobile/phase7-store-readiness.md',        'mobile',  'V',   'Store readiness: requirements, evidence and owner decisions'),
    ('docs/mobile/phase7-listing-and-review.md',     'mobile',  'VI',  'Store listing and reviewer access'),
    ('docs/mobile/phase8-handoff.md',                'mobile',  'VII', 'Phase 8 handoff: external validation, signing and submission'),
]

def slug(text):
    """GitHub's heading slug: lowercase, drop punctuation, spaces to hyphens."""
    s = text.strip().lower()
    s = re.sub(r'[^\w\s-]', '', s, flags=re.UNICODE)   # em dashes and commas go
    s = re.sub(r'\s', '-', s)
    return s

part_heading = {src: f"Part {label} — {title}" for src, _, label, title in PARTS}
anchor = {src: '#' + slug(part_heading[src]) for src, _, _, _ in PARTS}
by_base = {pathlib.Path(src).name: anchor[src] for src in anchor}

# docs/mobile files that are NOT folded in and must keep working as links
def fix_links(text, origin_dir):
    # 1. Links to a folded document become an in-page anchor.
    def link_sub(m):
        target = m.group(1)
        base = target.split('/')[-1]
        if base in by_base:
            return '](' + by_base[base] + ')'
        # 2. Not folded. The combined file lives in docs/reports/, so a bare
        #    or ../mobile/ reference from a docs/mobile source needs ../mobile/.
        if origin_dir == 'mobile' and '/' not in target:
            return '](../mobile/' + target + ')'
        return m.group(0)
    text = re.sub(r'\]\(((?:\.\./)?(?:mobile|reports)?/?[A-Za-z0-9._-]+\.md)\)', link_sub, text)

    # 3. Prose mentions in backticks -> point at the part instead of a file.
    for base, anc in by_base.items():
        label = part_heading[[s for s in anchor if pathlib.Path(s).name == base][0]]
        short = label.split(' — ')[0]
        text = text.replace('`' + base + ':93`', f'[{short}]({anc})')
        text = text.replace('`' + base + '`', f'[{short}]({anc})')
    return text

# Inside one document, a link reading like a filename is a leftover. Give each
# in-page link the part's own name instead.
part_label = {anchor[src]: f"Part {label}" for src, _, label, _ in PARTS}

def name_links(text):
    for anc, label in part_label.items():
        for base in list(by_base):
            stem = base[:-3]
            for shown in (base, stem):
                text = text.replace(f'[{shown}]({anc})', f'[{label}]({anc})')
    return text

# The document header already gives the date, branch and worktree. Seven
# repeats of it is noise, so each part's preamble loses the duplicated line and
# keeps whatever it said that the header does not.
STRIP = {
 'docs/reports/mobile-construction-phase-07.md': [
   ("September 23, 2026. Executor: Claude Opus 5. Branch:\n`track-b/p7-distribution-preparation`. Worktree:\n`/home/iamnaym0ri/projects/rora-p7-distribution-preparation`.\n\n", "")],
 'docs/mobile/phase7-recovery-contract.md': [
   ("September 23, 2026. Phase 7, `track-b/p7-distribution-preparation`. This\nsupersedes",
    "This supersedes")],
 'docs/mobile/phase7-release-manifest.md': [
   ("Phase 7, September 23, 2026. Branch `track-b/p7-distribution-preparation`,\nworktree `/home/iamnaym0ri/projects/rora-p7-distribution-preparation`.\n\n", "")],
 'docs/mobile/phase7-data-and-disclosures.md': [
   ("Phase 7, September 23, 2026. Branch `track-b/p7-distribution-preparation`.\n\n", "")],
 'docs/mobile/phase7-store-readiness.md': [
   ("Phase 7, September 23, 2026. Branch `track-b/p7-distribution-preparation`.\n\n", "")],
 'docs/mobile/phase7-listing-and-review.md': [
   ("Phase 7, September 23, 2026. Branch `track-b/p7-distribution-preparation`.\n", "")],
 'docs/mobile/phase8-handoff.md': [
   ("September 23, 2026. Phase 7 construction is on\n`track-b/p7-distribution-preparation`. The\n", "The\n")],
}

chunks = []
for src, origin, label, title in PARTS:
    raw = (ROOT / src).read_text()
    lines = raw.split('\n')
    # Drop the document's own H1 and any blank line right after it.
    assert lines[0].startswith('# '), src
    lines = lines[1:]
    while lines and not lines[0].strip():
        lines = lines[1:]
    body = '\n'.join(lines)
    for frm, to in STRIP.get(src, []):
        assert frm in body, (src, frm[:40])
        body = body.replace(frm, to, 1)
    # Demote every ATX heading by one level.
    body = re.sub(r'^(#{1,5}) ', lambda m: '#' * (len(m.group(1)) + 1) + ' ', body, flags=re.M)
    body = name_links(fix_links(body, origin))
    chunks.append(f"## {part_heading[src]}\n\n{body.rstrip()}\n")

toc = '\n'.join(
    f"{i+1}. [{part_heading[src]}]({anchor[src]})"
    for i, (src, _, _, _) in enumerate(PARTS)
)

header = f"""# Mobile construction — Phase 7: distribution preparation

September 23, 2026. Executor: Claude Opus 5. Branch
`track-b/p7-distribution-preparation`, worktree
`/home/iamnaym0ri/projects/rora-p7-distribution-preparation`.

**This is the whole of Phase 7 in one document.** It was seven files; they are
now seven parts, because nobody reading a release decision wants to open seven
tabs to find out whether the thing is ready. The content is unchanged — only
the headings moved down a level and cross-references became anchors.

One document is deliberately **not** folded in:
[the deferred setup and evidence register](../mobile/deferred-evidence.md).
It spans every phase — Phase 6 wrote into it, Phase 8 will too — and the
construction brief was explicit that there is one register and no competing
copies. Folding a shared, living register into one phase's report would make
exactly the competing copy it warns about.

The Phase 6 handoff that commissioned this work,
[phase7-handoff.md](../mobile/phase7-handoff.md), also stays where it is: it is
Phase 6's output, not Phase 7's.

### Contents

{toc}

---

"""

out = ROOT / 'docs/reports/mobile-construction-phase-07.md'
out.write_text(header + '\n---\n\n'.join(chunks))
print('wrote', out, len(header.split(chr(10))) + sum(len(c.split(chr(10))) for c in chunks), 'lines')
