import subprocess,sys,pathlib
source=pathlib.Path(sys.argv[1]).read_text() if sys.argv[1].endswith('.js') else sys.argv[1]
r=subprocess.run(['/Users/josh/.cache/rora-ios-tooling/wi',source],text=True,capture_output=True)
if len(sys.argv)>2: pathlib.Path(sys.argv[2]).write_text(r.stdout)
else: print(r.stdout)
if r.stderr: print(r.stderr,file=sys.stderr)
sys.exit(r.returncode)
