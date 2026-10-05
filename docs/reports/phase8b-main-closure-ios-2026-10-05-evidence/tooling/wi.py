#!/usr/bin/env python3
"""Evaluate JavaScript in Rora's WebView on the iPhone through Web Inspector (no app modification).

Works on any inspectable (Debug) build: uses the device's Web Inspector service over USB (pymobiledevice3).
Usage: wi.py '<async JS function body; return a JSON-serialisable value>'   (prints JSON)
       wi.py --pages                                                         (lists inspectable pages)
"""
import asyncio
import json
import logging
import sys
import time
import uuid
import warnings

warnings.filterwarnings("ignore")
logging.disable(logging.CRITICAL)

from pymobiledevice3.lockdown import create_using_usbmux  # noqa: E402
from pymobiledevice3.services.webinspector import WebinspectorService  # noqa: E402

BUNDLE = "com.rorasocial.app"


async def main() -> int:
    arg = sys.argv[1] if len(sys.argv) > 1 else "return location.pathname"
    timeout = float(__import__("os").environ.get("WI_WAIT", "25"))
    lockdown = await create_using_usbmux()
    inspector = WebinspectorService(lockdown=lockdown)
    await inspector.connect()
    try:
        pages = await inspector.get_open_application_pages(timeout=3)
        if arg == "--pages":
            for p in pages:
                print(p)
            return 0
        pages = [p for p in pages if p.application.bundle == BUNDLE]
        if not pages:
            print(json.dumps({"ok": False, "error": "no Rora page (app not running, or not an inspectable build)"}))
            return 2
        session = await inspector.inspector_session(pages[0].application, pages[0].page)
        await session.runtime_enable()
        key = "__wi_" + uuid.uuid4().hex[:10]
        body = json.dumps(arg)
        start = (
            f"window.{key}=undefined; (async()=>{{ {arg} }})()"
            f".then(v=>{{window.{key}={{ok:true,result:v===undefined?null:v}}}},"
            f"e=>{{window.{key}={{ok:false,error:String(e&&e.stack||e)}}}}); 0"
        )
        del body
        await session.runtime_evaluate(start)
        deadline = time.time() + timeout
        while time.time() < deadline:
            out = await session.runtime_evaluate(
                f"(window.{key}===undefined)?'__pending__':JSON.stringify(window.{key})", return_by_value=True
            )
            if out != "__pending__":
                await session.runtime_evaluate(f"delete window.{key}; 0")
                o = json.loads(out)
                print(json.dumps(o["result"]) if o.get("ok") else "ERROR: " + o.get("error", ""))
                return 0 if o.get("ok") else 1
            await asyncio.sleep(0.25)
        print(json.dumps({"ok": False, "error": "timeout"}))
        return 3
    finally:
        await inspector.close()


async def guarded() -> int:
    try:
        return await asyncio.wait_for(main(), timeout=float(__import__("os").environ.get("WI_TOTAL", "45")))
    except asyncio.TimeoutError:
        print(json.dumps({"ok": False, "error": "web inspector did not answer (phone locked or app in background?)"}))
        return 4


if __name__ == "__main__":
    sys.exit(asyncio.run(guarded()))
