"""Same-origin login recovery and opt-in creation of a separate account."""
from dataclasses import replace
import hashlib
import re
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from game_platform.observability import log_event
from game_platform.schemas import AuthResponse, UserWithPasswordOut
from pydantic import BaseModel, ConfigDict, Field

LIFETIME = 90 * 86400
MAX_BROWSERS = 12
router = APIRouter(prefix="/auth/browser-session", include_in_schema=False)


def _browser(request: Request):
    origin = str(request.base_url).rstrip("/")
    secure = request.url.scheme == "https"
    reason = None
    if not secure and request.url.hostname not in {"localhost", "127.0.0.1", "::1"}:
        reason = "https_required"
    elif request.headers.get("origin") != origin:
        reason = "origin_mismatch"
    elif request.headers.get("x-buildplay-session") != "1":
        reason = "session_header_required"
    elif request.headers.get("sec-fetch-site", "same-origin") != "same-origin":
        reason = "fetch_site_mismatch"
    if reason:
        # Expose a fixed marker for this guard. Keep request context out of the
        # response and use only bounded reason labels in the application log.
        log_event("browser_session_rejected", reason=reason)
        raise HTTPException(403, "Same-origin browser required",
                            headers={"X-BuildPlay-Recovery-Rejected": "browser-context"})
    return _cookies(request, origin, secure, "bp-")


def _club_browser(request: Request):
    origin, secure, *_ = _browser(request)
    return _cookies(request, origin, secure, "bp-club-")


def _cookies(request, origin, secure, prefix):
    prefix = ("__Host-" if secure else "") + prefix
    name = prefix + "recovery"
    binding = request.cookies.get(prefix + "browser", "")
    saved = request.cookies.get(name, "")
    owner, _, token = saved.partition(".")
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", owner) or not re.fullmatch(r"[a-zA-Z0-9_-]{43}", token):
        owner = token = ""
    return origin, secure, name, binding, owner, token


def _digest(origin, binding, token, user):
    # Password rotation invalidates all grants. Neither cookie alone is enough.
    return hashlib.sha256("\0".join((origin, binding, token, user.id, user.password)).encode()).hexdigest()


@router.post("/save")
def save(request: Request, response: Response, browser=Depends(_browser)):
    return _save(request, response, browser, "regular")


@router.post("/save-club")
def save_club(request: Request, response: Response, browser=Depends(_club_browser)):
    return _save(request, response, browser, "club")


def _save(request, response, browser, account_type):
    origin, secure, name, binding, owner, token = browser
    if not re.fullmatch("[0-9a-f]{32}", binding):
        raise HTTPException(400, "Browser storage unavailable")
    platform = request.app.state.platform
    user_id = request.headers.get("x-user-id")
    password = request.headers.get("x-user-password")
    # Authenticate through the usual lifecycle checks, then recheck the raw
    # login under the write lock so a merged alias keeps its own namespace.
    platform.authenticate(user_id=user_id, password=password)
    with platform._lock:
        user = platform._require_user(user_id)
        if user.account_type != account_type or not secrets.compare_digest(user.password.encode(), password.encode()):
            raise HTTPException(401)
        now = int(platform._clock().timestamp())
        grants = {k: v for k, v in user.browser_sessions.items() if v > now}
        result = {"saved": True}
        old = _digest(origin, binding, token, user) if owner == user.id else ""
        previous = grants.pop(old, 0)
        initial = _initial_club(platform, user, old if previous else "", now)
        if initial:
            result["initial_club"] = True
        if previous > now + LIFETIME // 2:
            return result
        token = secrets.token_urlsafe(32)
        while len(grants) >= MAX_BROWSERS:
            del grants[min(grants, key=grants.get)]
        digest = _digest(origin, binding, token, user)
        if initial:
            # Bind the one-time continuation to this browser on renewal.
            browsers = initial["browsers"]
            if old in browsers:
                browsers.remove(old)
            browsers.append(digest)
            platform._store.put_analytics("club_accounts", user.id, {"entries": {}, "initial": initial})
        grants[digest] = now + LIFETIME
        platform._store.put_user(replace(user, browser_sessions=grants))
    response.set_cookie(name, f"{user.id}.{token}", max_age=LIFETIME, path="/",
                        secure=secure, httponly=True, samesite="strict")
    return result


@router.post("/restore")
def restore(request: Request, browser=Depends(_browser)) -> UserWithPasswordOut | None:
    platform = request.app.state.platform
    with platform._lock:
        user = _selected(platform, browser, "regular")
        if not user:
            return None
        profile = UserWithPasswordOut.of_user(platform._resolve_replaced(user))
        return profile.model_copy(update={"id": user.id, "password": user.password})


def _selected(platform, browser, account_type):
    origin, _, _, binding, owner, token = browser
    if not owner or not re.fullmatch("[0-9a-f]{32}", binding):
        return None
    user = platform._store.get_user(owner)
    if not user or user.account_type != account_type:
        return None
    expiry = user.browser_sessions.get(_digest(origin, binding, token, user), 0)
    return user if expiry > platform._clock().timestamp() else None


@router.post("/forget")
def forget(request: Request, response: Response, browser=Depends(_browser)):
    return _forget(request, response, browser, "regular")


@router.post("/forget-club")
def forget_club(request: Request, response: Response, browser=Depends(_club_browser)):
    return _forget(request, response, browser, "club")


def _forget(request, response, browser, account_type):
    origin, secure, name, _, owner, token = browser
    # The client clears the companion cookie immediately, even when offline.
    binding = request.headers.get("x-buildplay-browser", "")
    if owner and re.fullmatch("[0-9a-f]{32}", binding):
        platform = request.app.state.platform
        with platform._lock:
            user = platform._store.get_user(owner)
            if user and user.account_type == account_type:
                grants = dict(user.browser_sessions)
                if grants.pop(_digest(origin, binding, token, user), None):
                    platform._store.put_user(replace(user, browser_sessions=grants))
    response.delete_cookie(name, path="/", secure=secure, httponly=True, samesite="strict")
    return {"forgotten": True}


class Signup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    # A preview only returns a label. Creation requires the same selection
    # and the exact address shown when the player chose to continue.
    selected: str = Field(min_length=1, max_length=128)
    resume: bool = False
    confirm: str | None = Field(default=None, min_length=1, max_length=254)


def verified_email(user):
    """Only use proof attached to a login, never a display/profile address."""
    from game_platform.review_accounts import DOMAIN
    candidates = []
    for link in user.linked_accounts:
        profile = link.provider_profile
        # Older organizer invitations created plain club_email links. Only
        # positive proof distinguishes a verified inbox from those claims.
        if profile.get("invitation_only"):
            continue
        if link.kind == "email" or (link.kind == "club_email" and profile.get("email_verified") is True):
            candidates.insert(0, link.identifier)
        elif link.kind in ("google", "apple") and profile.get("email_verified") in (True, "true"):
            candidates.append(profile.get("email"))
        elif link.kind == "discord" and profile.get("verified") is True:
            candidates.append(profile.get("email"))
        elif link.kind == "github":
            candidates.extend(e.get("email") for e in profile.get("emails") or []
                              if isinstance(e, dict) and e.get("verified") is True and e.get("primary") is True)
    for value in candidates:
        if isinstance(value, str):
            email = value.strip().lower()
            if len(email) <= 254 and not email.endswith(DOMAIN) and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
                return email
    return None


def _initial_club(platform, user, digest, now):
    if (user.account_type != "regular" or not user.linked_accounts or user.replaced_by_user_id
            or user.deletion_requested_at or user.deletion_scheduled_at):
        return None
    index = platform._store.get_analytics("club_accounts", user.id) or {}
    grant = index.get("initial")
    if not grant or grant["expires"] <= now or index.get("entries"):
        return None
    if grant["browsers"] and digest not in grant["browsers"]:
        return None
    return grant


def _resume_club(platform, user, browser):
    origin, _, _, binding, _, token = browser
    digest = _digest(origin, binding, token, user)
    grant = _initial_club(platform, user, digest, int(platform._clock().timestamp()))
    if not grant:
        return None
    target = platform._store.get_user(grant["target"])
    if (not target or target.account_type != "club" or target.replaced_by_user_id
            or target.deletion_requested_at or target.deletion_scheduled_at or len(target.linked_accounts) != 1):
        return None
    link = target.linked_accounts[0]
    # A matching address alone never confers access. Also require the
    # original account, its browser grant and the unchanged login.
    if link.kind == "club_review":
        if not any(a.kind == "review" and a.identifier == link.identifier for a in user.linked_accounts):
            return None
    elif link.kind != "club_email" or verified_email(user) != link.identifier:
        return None
    grant["browsers"] = [key for key in grant["browsers"] if key != digest and key in user.browser_sessions]
    row = {"entries": {}, "initial": grant} if grant["browsers"] else {"entries": {}}
    platform._store.put_analytics("club_accounts", user.id, row)
    return {"resumed": AuthResponse.of(target)}


def _signup(platform, browser, body, source_type):
    from game_platform.api import _login_success
    from game_platform.clubs import atomic
    from game_platform.models import User

    def provision():
        selected = _selected(platform, browser, source_type)
        if not selected or selected.id != body.selected:
            return None
        if source_type == "regular" and body.resume and body.confirm is None:
            resumed = _resume_club(platform, selected, browser)
            if resumed:
                return resumed
        source = platform._resolve_replaced(selected)
        if source.is_tester or source.deletion_requested_at or source.deletion_scheduled_at:
            return None
        email = verified_email(source)
        if not email or (source_type == "club" and email in platform._trusted_reporter_contacts):
            return None
        kind = "club_email" if source_type == "regular" else "email"
        if platform._find_by_linked_account(kind, email):
            return None
        if body.confirm is None:
            return {"login": email}
        if body.confirm != email:
            return None
        user, _ = platform.login_with_linked_account(kind=kind, identifier=email, email=email,
                                                      display_name=source.display_name)
        assert isinstance(user, User)
        return user

    # The query store records the login credit only after the transaction commits.
    result = atomic(platform, provision)
    return {"account": _login_success(result, None)} if isinstance(result, User) else result


@router.post("/club-signup")
def club_signup(request: Request, body: Signup, browser=Depends(_browser)):
    return _signup(request.app.state.platform, browser, body, "regular")


@router.post("/regular-signup")
def regular_signup(request: Request, body: Signup, browser=Depends(_club_browser)):
    return _signup(request.app.state.platform, browser, body, "club")
