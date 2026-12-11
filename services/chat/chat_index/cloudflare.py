"""The two Cloudflare REST calls the index needs: Workers AI (embeddings) and Vectorize (upsert,
delete). Standard library only."""

from __future__ import annotations

import json
import os
import ssl
import time
import urllib.error
import urllib.request
from pathlib import Path

API = "https://api.cloudflare.com/client/v4/accounts/{account}"
ENV_KEYS = ("CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN")


class CloudflareError(RuntimeError):
    pass


def settings(environ=None, env_file: Path = Path(".env")) -> dict[str, str]:
    """From environment variables, else from .env (KEY=value lines). Never printed."""
    environ = os.environ if environ is None else environ
    file_values: dict[str, str] = {}
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            key, sep, value = line.strip().partition("=")
            if sep and not key.startswith("#"):
                file_values[key.strip()] = value.strip()
    values = {k: environ.get(k) or file_values.get(k) or "" for k in (*ENV_KEYS, "VECTORIZE_INDEX")}
    missing = [k for k in ENV_KEYS if not values[k]]
    if missing:
        raise CloudflareError(f"missing {', '.join(missing)} (set them as environment variables or in .env)")
    values["VECTORIZE_INDEX"] = values["VECTORIZE_INDEX"] or "wor-chat"
    return values


def _ssl_context() -> ssl.SSLContext:
    try:
        import certifi  # up-to-date CA list where the system one is missing (see wor_graph.neo4j_load)

        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


class Client:
    def __init__(self, account_id: str, token: str, opener=None, sleep=time.sleep):
        self.base = API.format(account=account_id)
        self.token = token
        self.opener = opener or (lambda req: urllib.request.urlopen(req, timeout=120, context=_ssl_context()))
        self.sleep = sleep

    def _post(self, path: str, body: bytes, content_type: str) -> dict:
        request = urllib.request.Request(
            self.base + path, data=body, method="POST",
            headers={"Authorization": f"Bearer {self.token}", "Content-Type": content_type},
        )
        for attempt in range(5):
            try:
                with self.opener(request) as response:
                    payload = json.loads(response.read())
                break
            except urllib.error.HTTPError as error:
                if error.code in (429, 500, 502, 503, 504) and attempt < 4:
                    self.sleep(2 ** attempt * 2)
                    continue
                detail = error.read().decode(errors="replace")[:500]
                raise CloudflareError(f"{path}: HTTP {error.code}: {detail}") from None
        if not payload.get("success", False):
            raise CloudflareError(f"{path}: {payload.get('errors')}")
        return payload.get("result") or {}

    def embed(self, model: str, texts: list[str]) -> list[list[float]]:
        result = self._post(f"/ai/run/{model}", json.dumps({"text": texts}).encode(), "application/json")
        vectors = result.get("data")
        if not isinstance(vectors, list) or len(vectors) != len(texts):
            raise CloudflareError(f"{model} returned {len(vectors or [])} vectors for {len(texts)} texts")
        return vectors

    def upsert(self, index: str, vectors: list[dict]) -> str:
        body = "".join(json.dumps(v) + "\n" for v in vectors).encode()
        result = self._post(f"/vectorize/v2/indexes/{index}/upsert", body, "application/x-ndjson")
        return result.get("mutationId", "")

    def delete(self, index: str, ids: list[str]) -> str:
        result = self._post(f"/vectorize/v2/indexes/{index}/delete_by_ids",
                            json.dumps({"ids": ids}).encode(), "application/json")
        return result.get("mutationId", "")
