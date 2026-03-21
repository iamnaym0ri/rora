scheduling build on Metal builder "builder-yvyapv"
receiving snapshot1.2 GB1m 40s
[snapshot] received sha256:8f23a7e5c81956437047f5ef28581f2d4fb024ad1215ddcdffd78d14f0404752 md5:558e82663556e4b508c54f8a60f2d7ca
root directory set as 'embed-worker'
root directory sanitized to 'embed-worker'
analyzing snapshot1.2 GB15.6s
uploading snapshot1.2 GB36.7s
scheduling build on Metal builder "builder-didypf"
fetched snapshot sha256:8f23a7e5c81956437047f5ef28581f2d4fb024ad1215ddcdffd78d14f0404752 (1.3 GB bytes)
fetching snapshot152.2 MB2.3s
fetched snapshot sha256:9d69214a497a1573b84ee5214c8b55d0e2768ca36fecc15d628433b1edb957eb (160 MB bytes)
added file: embed-worker/__pycache__/rora_embed_worker.cpython-313.pyc
unpacking archive3 GB20.4s
using build driver railpack-v0.20.0
                   
╭─────────────────╮
│ Railpack 0.20.0 │
╰─────────────────╯
 
  ↳ Detected Python
  ↳ Using pip
            
  Packages  
  ──────────
  python  │  3.13.12  │  railpack default (3.13)
            
  Steps     
  ──────────
  ▸ install
    $ python -m venv /app/.venv
    $ pip install -r requirements.txt
            
  Deploy    
  ──────────
    $ uvicorn rora_embed_worker:app --host 0.0.0.0 --port $PORT
 
load build definition from ./railpack-plan.json
0ms
install mise packages: python
1s
mise python@3.13.12  [1/3] install
mise python@3.13.12  [1/3] download cpython-3.13.12+20260320-x86_64-unknown-linux-gnu-freethreaded-install_only_stripped.tar.gz
mise python@3.13.12  [1/3] extract cpython-3.13.12+20260320-x86_64-unknown-linux-gnu-freethreaded-install_only_stripped.tar.gz
mise ERROR Failed to install core:python@3.13.12: Python installation is missing a `lib` directory
mise ERROR Run with --verbose or MISE_VERBOSE=1 for more information
Build Failed: build daemon returned an error < failed to solve: process "mise install" did not complete successfully: exit code: 1 >
You reached the end of the range
Mar 21, 2026, 1:53 AM