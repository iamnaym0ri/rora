"""Load the isolated compiled component fixture; run inside iphone hold.

Only the fixture's temporary globals and DOM are changed. No native inputs,
API calls, storage writes or app source edits. Source chunks are never printed.
"""
import asyncio
import base64
import json
import logging
import pathlib
import sys
import warnings

warnings.filterwarnings('ignore')
logging.disable(logging.CRITICAL)
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService

async def main():
    source = pathlib.Path(sys.argv[1]).read_bytes()
    inspector = WebinspectorService(lockdown=await create_using_usbmux())
    await inspector.connect()
    try:
        pages = await inspector.get_open_application_pages(timeout=3)
        page = next(p for p in pages if p.application.bundle == 'com.rorasocial.app')
        session = await inspector.inspector_session(page.application, page.page)
        await session.runtime_enable()
        async def evaluate(js):
            return await asyncio.wait_for(session.runtime_evaluate(js, return_by_value=True), 15)
        await evaluate("document.getElementById('b5-video').pause();document.getElementById('b5-native-video-fixture').style.display='none';window.__b5Script='';0")
        encoded = base64.b64encode(source).decode()
        for start in range(0, len(encoded), 1000):
            await evaluate('window.__b5Script+=' + json.dumps(encoded[start:start+1000]) + ';0')
        await evaluate("(0,eval)(atob(window.__b5Script));delete window.__b5Script;0")
        print(json.dumps({'loadedBytes': len(source), 'method': 'Web Inspector fixture setup; not input evidence'}))
    finally:
        await inspector.close()

try:
    asyncio.run(asyncio.wait_for(main(), 90))
except Exception as error:
    print(json.dumps({'error': type(error).__name__}))
    sys.exit(1)
