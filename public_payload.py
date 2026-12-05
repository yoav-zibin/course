"""Reusable wire representations of public responses."""

import gzip
import hashlib
from dataclasses import dataclass

from starlette.requests import Request
from starlette.responses import Response


def _accepts_gzip(header: str) -> bool:
    wildcard = False
    for entry in header.lower().split(","):
        encoding, *parameters = entry.strip().split(";")
        if encoding.strip() not in ("gzip", "*"):
            continue
        quality = 1.0
        for param in parameters:
            name, _, value = param.partition("=")
            if name.strip() == "q":
                try:
                    quality = float(value.strip())
                except ValueError:
                    quality = 0.0
                break
        accepted = 0 < quality <= 1
        if encoding.strip() == "gzip":
            return accepted
        wildcard = accepted
    return wildcard


@dataclass(frozen=True)
class PublicPayload:
    body: bytes
    compressed: bytes | None
    etag: str
    compressed_etag: str | None

    @classmethod
    def build(cls, body: bytes):
        compressed = gzip.compress(body, compresslevel=6, mtime=0) if len(body) >= 500 else None
        return cls(body, compressed, cls._etag(body),
                   cls._etag(compressed) if compressed is not None else None)

    @staticmethod
    def _etag(body: bytes) -> str:
        return '"' + hashlib.sha256(body).hexdigest()[:32] + '"'

    def response(self, request: Request, *, media_type="application/json", headers=None):
        encoding = request.headers.get("accept-encoding", "")
        use_gzip = self.compressed is not None and _accepts_gzip(encoding)
        body = self.compressed if use_gzip else self.body
        etag = (headers or {}).get("ETag") or (self.compressed_etag if use_gzip else self.etag)
        outgoing = {"Cache-Control": "no-cache", **(headers or {}),
                    "ETag": etag, "Vary": "Accept-Encoding"}
        validators = request.headers.get("if-none-match", "").split(",")
        if any(tag.strip().removeprefix("W/") in ("*", etag) for tag in validators):
            return Response(status_code=304, headers=outgoing)
        if use_gzip:
            outgoing["Content-Encoding"] = "gzip"
        elif self.compressed is not None and "gzip" in encoding.lower():
            outgoing["Content-Encoding"] = "identity"
        return Response(body, headers=outgoing, media_type=media_type)


def cached_public_payload(platform, key, render):
    cache = getattr(platform._store, "public_game_payload", None)
    if cache is not None and platform._bundle_games_ttl_seconds > 0:
        return cache(key, render)
    return render()
