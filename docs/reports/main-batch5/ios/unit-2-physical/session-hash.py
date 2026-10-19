"""Read-only API cookie hashes through Web Inspector. Never prints cookie values."""
import asyncio
import hashlib
import json
import logging
import warnings
warnings.filterwarnings('ignore')
logging.disable(logging.CRITICAL)
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService

async def main():
    inspector = WebinspectorService(lockdown=await create_using_usbmux())
    await inspector.connect()
    try:
        pages = await inspector.get_open_application_pages(timeout=3)
        page = next(p for p in pages if p.application.bundle == 'com.rorasocial.app')
        session = await inspector.inspector_session(page.application, page.page)
        response = await session.send_command('Page.getCookies')
        if 'message' in response.get('params', {}):
            response = json.loads(response['params']['message'])
        cookies = response.get('result', response).get('cookies', [])
        rows = [{k: c.get(k) for k in ['domain', 'path', 'httpOnly', 'secure', 'sameSite', 'expires']} |
                {'sha256': hashlib.sha256(c['value'].encode()).hexdigest()}
                for c in cookies if c.get('domain', '').lstrip('.') == 'api.rorasocial.com' and c.get('httpOnly')]
        assert rows, 'No API HttpOnly cookie found'
        print(json.dumps({'method': 'Web Inspector Page.getCookies; hash-only', 'cookies': rows}))
    finally:
        await inspector.close()

asyncio.run(asyncio.wait_for(main(), 40))
