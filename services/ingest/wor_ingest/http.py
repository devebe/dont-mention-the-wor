"""Minimal HTTP GET with retries, using only the standard library."""

from __future__ import annotations

import time
import urllib.error
import urllib.request
from collections.abc import Callable

USER_AGENT = "dont-mention-the-wor-ingest/0.1"

Getter = Callable[[str], bytes]


class FetchError(RuntimeError):
    pass


def get(url: str, *, retries: int = 3, timeout: float = 60.0, backoff: float = 2.0) -> bytes:
    # The SRU service answers "Accept: */*" with HTTP 406; asking for XML explicitly gets a 200.
    request = urllib.request.Request(
        url, headers={"Accept": "application/xml", "User-Agent": USER_AGENT}
    )
    last_error: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            last_error = error
            if 400 <= error.code < 500 and error.code != 429:
                break  # client errors will not fix themselves
        except (urllib.error.URLError, TimeoutError) as error:
            last_error = error
        if attempt < retries:
            time.sleep(backoff ** attempt)
    raise FetchError(f"GET {url} failed: {last_error}")
