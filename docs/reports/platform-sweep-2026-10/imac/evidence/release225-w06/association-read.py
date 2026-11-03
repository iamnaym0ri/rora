"""Passive public association reads. No redirect following or phone changes."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import json
import subprocess

EXPECTED = "9W8CN9V8NR.com.rorasocial.app"
HOSTS = ["rorasocial.com", "app.rorasocial.com", "www.rorasocial.com"]


def read(host):
    url = "https://" + host + "/.well-known/apple-app-site-association"
    result = subprocess.run(
        ["curl", "--silent", "--show-error", "--connect-timeout", "8", "--max-time", "20",
         "--dump-header", "-", url], capture_output=True, timeout=25,
    )
    answer = {"url": url, "curlExit": result.returncode, "redirectsFollowed": False}
    if result.returncode:
        answer["result"] = "transport failed; no association claim"
        return answer
    headers, body = result.stdout.split(b"\r\n\r\n", 1)
    if headers.splitlines()[0].endswith(b"Connection established"):
        headers, body = body.split(b"\r\n\r\n", 1)
    answer["status"] = int(headers.splitlines()[0].split()[1])
    for line in headers.splitlines()[1:]:
        key, _, value = line.partition(b":")
        if key.lower() in [b"content-type", b"location"]:
            answer[key.decode().lower()] = value.decode().strip()
    answer["bodySha256"] = sha256(body).hexdigest()
    try:
        data = json.loads(body)
        details = data.get("applinks", {}).get("details", [])
        answer["expectedAppPresent"] = any(EXPECTED in row.get("appIDs", []) for row in details)
        answer["components"] = [row.get("components") for row in details if EXPECTED in row.get("appIDs", [])]
    except (ValueError, TypeError, AttributeError):
        answer["expectedAppPresent"] = False
    answer["associationReady"] = answer["status"] == 200 and answer["expectedAppPresent"]
    return answer


if __name__ == "__main__":
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(read, HOSTS))
    result = {"at": datetime.now(timezone.utc).isoformat(), "method": "passive public HTTPS GET; not phone proof",
              "expectedAppIdentifier": EXPECTED, "origins": rows}
    Path(__file__).with_name("association-read.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))
