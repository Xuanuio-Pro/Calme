"""Bound report bodies before multipart parsing can spool unbounded uploads."""
import tempfile
import asyncio
from starlette.responses import JSONResponse
from app.core.config import get_settings


class UploadLimitMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http' or scope['method'] != 'POST' or scope['path'].rstrip('/') != '/api/v1/reports':
            return await self.app(scope, receive, send)
        settings = get_settings()
        maximum = settings.MAX_UPLOAD_BYTES * settings.MAX_ATTACHMENTS + 64 * 1024
        total = 0
        with tempfile.SpooledTemporaryFile(max_size=1024*1024) as body:
            while True:
                message = await receive()
                if message['type'] == 'http.disconnect':
                    return
                chunk = message.get('body', b'')
                total += len(chunk)
                if total > maximum:
                    response = JSONResponse({'detail': 'Tong dung luong upload vuot gioi han'}, status_code=413)
                    return await response(scope, receive, send)
                await asyncio.to_thread(body.write, chunk)
                if not message.get('more_body', False):
                    break
            body.seek(0)
            consumed = 0
            async def replay():
                nonlocal consumed
                if consumed >= total and total != 0:
                    return await receive()
                chunk = await asyncio.to_thread(body.read, 64*1024)
                consumed += len(chunk)
                return {'type':'http.request', 'body':chunk, 'more_body':consumed < total}
            await self.app(scope, replay, send)
