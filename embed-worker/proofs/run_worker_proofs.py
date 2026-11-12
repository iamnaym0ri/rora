"""Run every offline worker proof, then the Docker-backed ones. One line per proof.

    python3 embed-worker/proofs/run_worker_proofs.py            all
    python3 embed-worker/proofs/run_worker_proofs.py --offline  no Docker
    python3 embed-worker/proofs/run_worker_proofs.py --ci       the CI job (Rora Backend Suites,
                                                                "Embed Worker Proofs"): standard library only

The --ci list needs no package, no network and no credential: those files load the functions they test from
the worker source themselves. The rest of OFFLINE needs the packages below and runs where they are installed.

Needs: fastapi, pydantic, psycopg[binary], requests, pillow, google-auth, httpx
(torch and open_clip are NOT needed; the worker imports them lazily).
integration_real_migrations_pg needs node too: it starts the DB workstream's
rehearsal database (backend-logic/tests/helpers/mediaSafetySchema.mjs) with all
14 MEDIA_SAFETY migrations. The two `_pg` harnesses driven by backend-logic (publication_pipeline_pg.py,
publication_edit_gate_pg.py) are not run here; their Node harnesses own them.
"""

import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
OFFLINE = ["media_policy_contract", "google_credentials_contract", "vision_rendition_contract",
           "video_adapter_contract", "specialist_and_result_contract", "safety_providers_contract",
           "safety_unanswered_contract", "content_tier_contract", "publication_pipeline_contract",
           "verify_tool_contract", "database_url_contract", "scan_parts_contract", "provider_gif_contract",
           "unchecked_image_contract", "unchecked_video_contract", "seed_drain_contract"]
DOCKER = ["media_dispatch_pg", "video_e2e_pg", "integration_real_migrations_pg"]
CI = ["media_policy_contract", "content_tier_contract", "database_url_contract", "scan_parts_contract",
      "scan_failed_contract", "prescreen_contract", "provider_gif_contract", "unchecked_image_contract",
      "unchecked_video_contract", "seed_drain_contract"]


def main() -> int:
    names = CI if "--ci" in sys.argv else OFFLINE + ([] if "--offline" in sys.argv else DOCKER)
    failed = []
    for name in names:
        started = time.monotonic()
        completed = subprocess.run([sys.executable, os.path.join(HERE, f"{name}.py")], capture_output=True,
                                   text=True, timeout=1200)
        tail = [line for line in (completed.stdout + completed.stderr).splitlines()
                if line.startswith(("Ran ", "OK", "FAILED", "SKIP")) or "passed" in line]
        print(f"{'PASS' if completed.returncode == 0 else 'FAIL'}  {name:34s} {time.monotonic() - started:5.1f}s  "
              f"{' | '.join(tail[-3:])}")
        if completed.returncode != 0:
            failed.append(name)
    print(f"\n{len(names) - len(failed)}/{len(names)} proof files passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
