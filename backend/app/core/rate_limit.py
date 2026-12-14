import time
from collections import defaultdict, deque
from threading import Lock
from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """Lightweight in-memory rate limiter suitable for single-instance prototype deployment."""

    def __init__(self, max_requests: int, window_seconds: int):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait a moment before trying again.",
                )
            q.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


auth_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)
assistant_limiter = SlidingWindowRateLimiter(max_requests=25, window_seconds=60)
upload_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)


def rate_limit_auth(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    auth_limiter.check(f"auth:{client_ip}")


def rate_limit_assistant(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    assistant_limiter.check(f"assistant:{client_ip}")


def rate_limit_upload(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    upload_limiter.check(f"upload:{client_ip}")
