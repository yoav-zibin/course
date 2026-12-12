"""Email magic links: signed, single-use login tokens with a 15 minute TTL.

A token is an HMAC-signed payload (email, expiry, random nonce). The signing
key is generated per process and the issued nonce is remembered server-side,
so a token works exactly once and a server restart fails closed, the same
trade-off the login-code store and app_auth.AppSessions already make. Rate
limits mirror the email login-code limits in service.py: at most 5 starts per
identifier per hour and 10 per client per hour.
"""

import base64
import hashlib
import hmac
import json
import secrets
import threading
import time
from typing import Callable

MAGIC_LINK_TTL_SECONDS = 900
MAGIC_LINK_MAX_STARTS_PER_HOUR = 5
MAGIC_LINK_MAX_STARTS_PER_CLIENT_PER_HOUR = 10


class MagicLinkError(Exception):
    """The token is invalid, expired, or was already used."""


class MagicLinkRateLimitError(MagicLinkError):
    """Too many magic links were requested."""


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


class MagicLinkStore:
    def __init__(
        self,
        *,
        secret: bytes | None = None,
        clock: Callable[[], float] = time.time,
        ttl_seconds: int = MAGIC_LINK_TTL_SECONDS,
    ) -> None:
        self._secret = secret if secret is not None else secrets.token_bytes(32)
        self._clock = clock
        self._ttl = ttl_seconds
        self._lock = threading.Lock()
        # nonce digest -> expiry (unix seconds)
        self._issued: dict[str, float] = {}
        self._starts: dict[str, list[float]] = {}
        self._client_starts: dict[str, list[float]] = {}

    def _sign(self, payload_part: str) -> str:
        return _b64url(hmac.new(self._secret, payload_part.encode("ascii"), hashlib.sha256).digest())

    def issue(self, email: str, client: str | None = None, *, link_user_id: str | None = None) -> str:
        with self._lock:
            now = self._clock()
            for table in (self._starts, self._client_starts):
                for key, times in list(table.items()):
                    recent = [when for when in times if now - when < 3600]
                    if recent:
                        table[key] = recent
                    else:
                        del table[key]
            self._issued = {k: v for k, v in self._issued.items() if v > now}
            starts = self._starts.get(email, [])
            client_starts = self._client_starts.get(client or "", [])
            if len(starts) >= MAGIC_LINK_MAX_STARTS_PER_HOUR or (
                client and len(client_starts) >= MAGIC_LINK_MAX_STARTS_PER_CLIENT_PER_HOUR
            ):
                raise MagicLinkRateLimitError("too many sign-in links requested; try again later")
            nonce = secrets.token_urlsafe(24)
            expires = now + self._ttl
            payload = {"e": email, "exp": expires, "n": nonce}
            if link_user_id is not None:
                payload["u"] = link_user_id
            payload_part = _b64url(json.dumps(payload, separators=(",", ":")).encode())
            self._issued[hashlib.sha256(nonce.encode()).hexdigest()] = expires
            self._starts[email] = [*starts, now]
            if client:
                self._client_starts[client] = [*client_starts, now]
            return payload_part + "." + self._sign(payload_part)

    def consume(self, token: str, *, caller_id: str | None = None, require_bound: bool = False) -> str:
        """Validates [token] and returns its email. Each token works once."""
        with self._lock:
            parts = token.strip().split(".")
            if len(parts) != 2:
                raise MagicLinkError("This sign-in link is invalid. Request a new one.")
            payload_part, signature = parts
            if not hmac.compare_digest(signature, self._sign(payload_part)):
                raise MagicLinkError("This sign-in link is invalid. Request a new one.")
            try:
                payload = json.loads(_b64url_decode(payload_part))
                email = payload["e"]
                expires = float(payload["exp"])
                nonce = payload["n"]
                if not isinstance(email, str) or not isinstance(nonce, str):
                    raise ValueError
            except (ValueError, KeyError, TypeError, UnicodeDecodeError):
                raise MagicLinkError("This sign-in link is invalid. Request a new one.") from None
            if expires <= self._clock():
                raise MagicLinkError("This sign-in link has expired. Request a new one.")
            owner = payload.get("u")
            if (require_bound and owner is None) or (owner is not None and owner != caller_id):
                raise MagicLinkError("Open this link in the BuildPlay account where you requested it.")
            digest = hashlib.sha256(nonce.encode()).hexdigest()
            if self._issued.pop(digest, None) is None:
                raise MagicLinkError("This sign-in link was already used. Request a new one.")
            return email
