"""Polite HTTP client: one request at a time, rate limited, with retries and backoff."""

from __future__ import annotations

import logging
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from urllib.parse import urlencode

log = logging.getLogger(__name__)

RETRY_STATUS = {429, 500, 502, 503, 504}


class FetchError(RuntimeError):
    pass


class Client:
    def __init__(
        self,
        user_agent: str,
        min_interval: float = 1.0,
        *,
        retries: int = 5,
        timeout: float = 60.0,
        opener: Callable = urllib.request.urlopen,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.user_agent = user_agent
        self.min_interval = min_interval
        self.retries = retries
        self.timeout = timeout
        self._open, self._sleep, self._clock = opener, sleep, clock
        self._last: float | None = None
        self.requests = 0

    def _wait_turn(self) -> None:
        if self._last is not None:
            remaining = self.min_interval - (self._clock() - self._last)
            if remaining > 0:
                self._sleep(remaining)
        self._last = self._clock()

    def get(self, url: str, params: list[tuple[str, str]] | None = None) -> bytes:
        if params:
            url = f"{url}?{urlencode(params)}"
        request = urllib.request.Request(
            url, headers={"User-Agent": self.user_agent, "Accept": "application/xml"}
        )
        for attempt in range(1, self.retries + 1):
            self._wait_turn()
            self.requests += 1
            try:
                with self._open(request, timeout=self.timeout) as response:
                    return response.read()
            except urllib.error.HTTPError as error:
                if error.code not in RETRY_STATUS:
                    detail = error.read()[:300].decode("utf-8", "replace")
                    raise FetchError(f"GET {url} -> HTTP {error.code}: {detail}") from error
                retry_after = error.headers.get("Retry-After") if error.headers else None
                delay = float(retry_after) if retry_after and retry_after.isdigit() else None
                problem = f"HTTP {error.code}"
            except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
                delay, problem = None, str(error)
            if attempt == self.retries:
                raise FetchError(f"GET {url} failed after {attempt} attempts: {problem}")
            delay = delay if delay is not None else min(2.0**attempt, 60.0)
            log.warning("GET %s: %s; retrying in %.0fs", url, problem, delay)
            self._sleep(delay)
        raise AssertionError("unreachable")
