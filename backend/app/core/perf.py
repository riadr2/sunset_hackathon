import time


class TimingMiddleware:
    """Measures server request time and exposes X-Query-Time-Ms on every response."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        start = time.perf_counter()

        async def send_wrapper(message):
            if message["type"] == "http.response.start":
                ms = (time.perf_counter() - start) * 1000
                headers = message.setdefault("headers", [])
                headers.append((b"x-query-time-ms", f"{ms:.2f}".encode()))
            await send(message)

        await self.app(scope, receive, send_wrapper)
