"""Bounded command recorder; run inside iphone hold. Native input stays native."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time

REPORT_ROOT = Path(__file__).resolve().parent.parent
HERE = Path(os.environ.get("RORA_IOS_CAPTURE_DIR", Path(__file__).resolve().parent)).resolve()
assert REPORT_ROOT in HERE.parents, "Capture directory must be in iMac reports"
PRIVATE = HERE / "private"
PRIVATE.mkdir(exist_ok=True)
IPHONE = Path.home() / ".local/share/rora-ios-device/bin/iphone"
PYTHON = Path.home() / ".cache/rora-ios-tooling/venv/bin/python"
WI = Path.home() / ".cache/rora-ios-tooling/wi.py"
ALLOWED = {"status", "app-state", "activate", "tap", "tap-element", "swipe", "type", "dismiss-keyboard", "find", "window-size"}
assert os.environ.get("IPHONE_LOCK_TOKEN"), "Run inside iphone hold"
log = HERE / "actions.jsonl"
count = 0
print(json.dumps({"ready": True, "exclusive_lock": True}), flush=True)
for line in sys.stdin:
    task = json.loads(line)
    if task["op"] == "exit":
        print(json.dumps({"closed": True, "commands_this_session": count}), flush=True)
        break
    count += 1
    name = task.get("name", f"step-{count:03}")
    assert name.replace("-", "").replace("_", "").isalnum()
    op = task["op"]
    assert not (HERE / (name + "-result.json")).exists()
    assert not (PRIVATE / (name + "-result.json")).exists(), "Use unique capture names"
    private = False
    if op == "record-tap":
        # A bounded native stream overlaps one native tap; no JS input.
        dest = PRIVATE / name
        assert not dest.exists()
        start = time.time()
        recorder = subprocess.Popen([str(IPHONE), "record", str(dest), "--seconds", "6"],
                                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        deadline = time.monotonic() + 3
        while not list(dest.glob("*.jpg")) and recorder.poll() is None and time.monotonic() < deadline:
            time.sleep(0.05)
        ready = bool(list(dest.glob("*.jpg")))
        tap_start = time.time() if ready else None
        tap = subprocess.run([str(IPHONE), "tap", *task["args"]],capture_output=True,text=True,timeout=15) if ready else None
        tap_end = time.time() if tap else None
        stdout,stderr = recorder.communicate(timeout=15)
        raw = json.dumps({"recordStart":start,"firstFrameReadyBeforeTap":ready,"tapStart":tap_start,"tapEnd":tap_end,
                          "tapExit":tap.returncode if tap else None,"tap":json.loads(tap.stdout) if tap else None,
                          "recordExit":recorder.returncode,"record":json.loads(stdout),"stderr":stderr})
        target = PRIVATE / (name + "-result.json")
        target.write_text(raw)
        receipt = {"at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"name":name,"operation":op,
                   "method":"native MJPEG capture overlapping one WebDriverAgent tap","exit":0 if ready and tap.returncode==0 and recorder.returncode==0 else 1,
                   "args":task["args"],"result_sha256":hashlib.sha256(raw.encode()).hexdigest(),"result":str(target.relative_to(HERE)),"private_capture":True}
        with log.open("a") as stream: stream.write(json.dumps(receipt)+"\n")
        print(json.dumps(receipt),flush=True)
        print(raw,flush=True)
        continue
    if op in {"screenshot", "source", "record"}:
        private = True
        dest = PRIVATE / (name + {"screenshot": ".png", "source": ".json", "record": ""}[op])
        cmd = [str(IPHONE), op]
        cmd += ["--out", str(dest)] if op == "source" else [str(dest)]
        if op == "record":
            cmd += ["--seconds", str(min(10, task.get("seconds", 4)))]
        method = "native capture" if op != "source" else "native accessibility tree"
    elif op == "inspect":
        script = (HERE / task["script"]).resolve()
        assert HERE.parent in script.parents
        cmd = [str(PYTHON), str(WI), script.read_text()]
        method = "JavaScript inspection only"
    else:
        assert op in ALLOWED
        cmd = [str(IPHONE), op, *task.get("args", [])]
        method = "native WebDriverAgent command"
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=55,
                            env={**os.environ, "WI_TOTAL": "15", "WI_WAIT": "8", "IPHONE_LOCK_WAIT": "1"})
    raw = result.stdout
    target = (PRIVATE if private else HERE) / (name + "-result.json")
    target.write_text(raw)
    receipt = {"at": datetime.datetime.now(datetime.timezone.utc).isoformat(), "name": name,
               "operation": op, "method": method, "exit": result.returncode,
               "args": task.get("args", []), "result_sha256": hashlib.sha256(raw.encode()).hexdigest(),
               "result": str(target.relative_to(HERE)), "private_capture": private}
    if result.stderr:
        (PRIVATE / (name + "-stderr.txt")).write_text(result.stderr)
    with log.open("a") as stream:
        stream.write(json.dumps(receipt) + "\n")
    print(json.dumps(receipt), flush=True)
    if not private:
        print(raw, flush=True)
