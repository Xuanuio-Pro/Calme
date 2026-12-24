"""Sliding-window limits kept in this process's memory (the server runs one worker by default)."""
import math
import time
from collections import deque

from fastapi import HTTPException, Request


class RateLimiter:
    def __init__(self, max_keys: int = 20_000):
        self._hits: dict[str, deque[float]] = {}
        self._max_keys = max_keys

    def clear(self) -> None:
        self._hits.clear()

    def _window(self, key: str, seconds: int) -> deque[float]:
        hits = self._hits.get(key)
        if hits is None:
            if len(self._hits) >= self._max_keys:
                # Drop the keys that have been idle longest.
                for old in sorted(self._hits, key=lambda k: self._hits[k][-1] if self._hits[k] else 0)[:self._max_keys // 10]:
                    del self._hits[old]
            hits = self._hits[key] = deque()
        limit = time.monotonic() - seconds
        while hits and hits[0] <= limit:
            hits.popleft()
        return hits

    def check(self, key: str, limit: int, seconds: int) -> None:
        """Refuse with 429 when `key` already used up its limit; does not count this call."""
        hits = self._window(key, seconds)
        if len(hits) >= limit:
            wait = max(1, math.ceil(hits[0] + seconds - time.monotonic()))
            minutes = math.ceil(wait / 60)
            raise HTTPException(429, f"Bạn thao tác quá nhanh. Vui lòng thử lại sau {minutes} phút.",
                                headers={"Retry-After": str(wait)})

    def add(self, key: str, seconds: int) -> None:
        self._window(key, seconds).append(time.monotonic())

    def hit(self, key: str, limit: int, seconds: int) -> None:
        """Count this call, or refuse it."""
        self.check(key, limit, seconds)
        self.add(key, seconds)


limiter = RateLimiter()


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"
