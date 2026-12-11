"""Ephemeral WebRTC rendezvous on the active API process."""
import base64
import hashlib
import hmac
import json
import threading
import time
from pathlib import Path
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field


class Signal(BaseModel):
    peer: str = Field(max_length=128)
    kind: Literal["offer", "answer", "candidate"]
    data: str = Field(max_length=65536)


def ice_servers(user):
    servers = [{"urls": ["stun:stun.l.google.com:19302"]}]
    try:
        secret = Path("/etc/buildplay/turn-secret").read_bytes().strip()
    except FileNotFoundError:
        return servers
    username = f"{int(time.time()) + 3600}:{user}"
    credential = base64.b64encode(hmac.digest(secret, username.encode(), hashlib.sha1)).decode()
    return [*servers, {"urls": ["stun:buildplay.fun:3478"]}, {"urls": ["turn:buildplay.fun:3478?transport=udp", "turn:buildplay.fun:3478?transport=tcp"],
                       "username": username, "credential": credential}]


def install(app):
    from game_platform.api import Platform, CallerId
    from game_platform.messenger import room_for
    lock = threading.RLock()
    calls = {}

    def invitation_for(platform, room_id, call_id):
        store = platform._store
        ref = store.ref("messenger_receipts", json.dumps([room_id, call_id]))
        return ref, store.raw_get(ref)

    def active(platform, room_id, call_id, caller, join=False):
        room = room_for(platform, caller, room_id)
        now = time.monotonic()
        for key, peers in list(calls.items()):
            for member in list(peers):
                if peers[member]["seen"] < now - 45:
                    del peers[member]
            if not peers:
                del calls[key]
        key = (room_id, call_id)
        if join:
            _, invitation = invitation_for(platform, room_id, call_id)
            if (not invitation or invitation.get("ended") or caller in invitation.get("declined", ())
                    or invitation["expires"] < time.time() and key not in calls):
                raise HTTPException(410, "Call ended")
            members = set(calls.get(key, {})) | {invitation["sender"]}
            user = platform._require_user(caller)
            if members & user.blocked_user_ids or any(caller in platform._require_user(i).blocked_user_ids for i in members):
                raise HTTPException(403, "Call unavailable")
            calls.setdefault(key, {}).setdefault(caller, {"events": [], "seq": 0, "seen": now})
        peers = calls.get(key, {})
        if caller not in peers:
            raise HTTPException(410, "Call ended")
        blocked = platform._require_user(caller).blocked_user_ids
        if set(peers) & blocked or any(caller in platform._require_user(i).blocked_user_ids for i in peers):
            del peers[caller]
            raise HTTPException(403, "Call ended")
        peers[caller]["seen"] = now
        return peers

    prefix = "/messenger/rooms/{room_id}/calls/{call_id}"

    @app.get(prefix + "/invitation")
    def invitation(room_id: str, call_id: str, platform: Platform, caller_id: CallerId):
        with lock:
            room = room_for(platform, caller_id, room_id)
            _, invite = invitation_for(platform, room_id, call_id)
            ringing = bool(invite and not invite.get("ended") and invite["expires"] > time.time()
                           and caller_id not in invite.get("declined", ())
                           and caller_id not in calls.get((room_id, call_id), {}))
            return {"ringing": ringing, "members": room["members"]}

    @app.post(prefix + "/decline")
    def decline(room_id: str, call_id: str, platform: Platform, caller_id: CallerId):
        with lock:
            room = room_for(platform, caller_id, room_id)
            ref, invite = invitation_for(platform, room_id, call_id)
            if not invite or caller_id == invite["sender"]:
                raise HTTPException(404, "Call unavailable")
            declined = set(invite.get("declined", ())) | {caller_id}
            ended = set(room["members"]) <= declined | {invite["sender"]}
            platform._store.raw_put(ref, dict(invite, declined=sorted(declined), ended=ended or invite.get("ended", False)))
            if ended:
                calls.pop((room_id, call_id), None)
            return {"declined": True}

    @app.post(prefix + "/join")
    def join(room_id: str, call_id: str, platform: Platform, caller_id: CallerId):
        with lock:
            peers = active(platform, room_id, call_id, caller_id, True)
            return {"peers": list(peers), "iceServers": ice_servers(caller_id)}

    @app.get(prefix)
    def poll(room_id: str, call_id: str, platform: Platform, caller_id: CallerId, after: int = 0):
        with lock:
            peers = active(platform, room_id, call_id, caller_id)
            mine = peers[caller_id]
            mine["events"] = [e for e in mine["events"] if e["seq"] > after]
            return {"peers": list(peers), "events": mine["events"]}

    @app.post(prefix)
    def signal(room_id: str, call_id: str, body: Signal, platform: Platform, caller_id: CallerId):
        with lock:
            peers = active(platform, room_id, call_id, caller_id)
            peer = peers.get(body.peer)
            if not peer or body.peer == caller_id:
                raise HTTPException(409, "Participant left")
            if len(peer["events"]) >= 160:
                raise HTTPException(429, "Too many pending signals")
            peer["seq"] += 1
            peer["events"].append({"seq": peer["seq"], "peer": caller_id, "kind": body.kind, "data": body.data})
        return {"sent": True}

    @app.delete(prefix)
    def leave(room_id: str, call_id: str, platform: Platform, caller_id: CallerId):
        with lock:
            room_for(platform, caller_id, room_id)
            peers = calls.get((room_id, call_id), {})
            peers.pop(caller_id, None)
            ref, invite = invitation_for(platform, room_id, call_id)
            if invite and caller_id == invite["sender"] and not peers:
                platform._store.raw_put(ref, dict(invite, ended=True))
        return {"left": True}
