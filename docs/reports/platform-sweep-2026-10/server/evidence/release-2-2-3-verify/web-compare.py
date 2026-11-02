# Served legal pages (rorasocial.com) vs the local R2.2.3 build (/tmp/r223asm/x = git archive of 2b3db113, whose
# rora-frontend tree equals R2.2.3's; diff -rq exit 0), with only the bundle file name normalised.
import subprocess, re, hashlib, sys
D = sys.argv[1]
norm = lambda b: re.sub(rb"/assets/index-[A-Za-z0-9_-]+\.(js|css)", rb"/assets/index-X.\1", b)
for page in ["privacy", "terms", "child-safety", "community-guidelines", "contact", "delete-account"]:
    served = subprocess.run(["curl", "-sS", "-L", "-m", "40", "-A", "Mozilla/5.0 rora-release-2-2-3-verify", f"https://rorasocial.com/{page}"], capture_output=True).stdout
    local = open(f"{D}/{page}.html", "rb").read()
    print(f"/{page} served={hashlib.sha256(served).hexdigest()[:16]} local={hashlib.sha256(local).hexdigest()[:16]} normalised={'EQUAL' if norm(served)==norm(local) else 'DIFFER'}")
