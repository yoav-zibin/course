"""One-time operator migration of pre-split club seats. No public endpoint."""

from dataclasses import replace

from game_platform import clubs
from game_platform.browser_session import LIFETIME, verified_email
from game_platform.club_play import require
from game_platform.models import LinkedAccount
from game_platform.query_store import MOVE_ADAPTER


def provision_next(platform, slug):
    """Handle one pre-split member per transaction. Never accept a target user."""
    store = platform._store
    club = clubs.lookup(store, slug)
    pending = [row for row in club["members"].values() if not row.get("account_type")]
    if not pending:
        return {"provisioned": 0}
    uid = pending[0]["uid"]
    source = platform.get_user(uid)
    require(source.account_type == "regular" and slug in clubs.mine(store, source), "Membership changed.")
    # Merges move boards to the survivor but leave membership indexes under
    # the original IDs. Require the survivor to own this exact legacy row.
    source_ids = {source.id, *source.replaced_user_ids}
    require(uid in source_ids and not source.deletion_requested_at and not source.deletion_scheduled_at,
            "Account changed.")
    if source.is_tester:
        review, = source.linked_accounts
        require(review.kind == "review", "Unknown review identity.")
        link = LinkedAccount(kind="club_review", identifier=review.identifier, linked_at=platform.now())
        email = ""
    else:
        email = verified_email(source) or ""
        require(email, "No verified email for this membership.")
        link = LinkedAccount(kind="club_email", identifier=email, linked_at=platform.now(),
                             provider_profile={"email_verified": True})
    require(not platform._find_by_linked_account(link.kind, link.identifier), "Clubs login already in use.")
    own = {"entries": {}}
    changed = {}
    for uid in (source.id, *source.replaced_user_ids):
        for slug, entry in (store.get_analytics("club_accounts", uid) or {}).get("entries", {}).items():
            require(slug not in own["entries"], "Already a member. Choose a different Clubs account.")
            club = clubs.lookup(store, slug)
            row = club["members"].get(entry["member"])
            require(row and row["uid"] == uid, "Membership changed.")
            own["entries"][slug] = entry
            changed[slug] = club
    require(changed and len(own["entries"]) <= 40 and sum(e["owner"] for e in own["entries"].values()) <= 8,
            "Check your memberships and club limits.")
    # Only the finite set of old memberships can take this path. Re-read the
    # boards under the same lock and preserve game logic IDs and member IDs.
    matches = [m for m in store.list_matches_involving(source.id) if m.club_id in changed]
    require(len(matches) <= 96 and sum(len(m.moves) for m in matches) <= 250,
            "Club history exceeds the single-transaction limit.")
    target = platform.create_user(display_name=source.display_name, account_type="club", email=email,
                                  linked_accounts=(link,))
    for slug, entry in own["entries"].items():
        changed[slug]["members"][entry["member"]].update(uid=target.id, account_type="club")
    for match in matches:
        _move_seat(platform, match, source_ids, target.id)
    for club in changed.values():
        clubs.save(store, club)
        if club["events"] and getattr(store, "scalable", False):
            clubs.play.queue(platform, club["id"], platform.now())
    store.put_analytics("club_accounts", target.id, own)
    # The original browsers can initialize the new login once each. When
    # no browser grant survives, reserve just the first signed-in browser.
    now = int(platform.now().timestamp())
    browsers = [key for key, expiry in source.browser_sessions.items() if expiry > now]
    initial = dict(target=target.id, browsers=browsers, expires=now + LIFETIME)
    store.put_analytics("club_accounts", source.id, {"entries": {}, "initial": initial})
    for uid in source.replaced_user_ids:
        store.put_analytics("club_accounts", uid, {"entries": {}})
    return {"provisioned": 1}


def _move_seat(platform, match, source_ids, target):
    store = platform._store
    scalable = getattr(store, "scalable", False)
    moves = []
    for i, move in enumerate(match.moves):
        if move.made_by_user_id in source_ids:
            move = replace(move, made_by_user_id=target)
            if scalable:
                ref = store.ref("matches", match.id).collection("moves").document(f"{i:012}")
                store.raw_put(ref, {"json": MOVE_ADAPTER.dump_json(move).decode()})
        moves.append(move)

    def moved(uid):
        return target if uid in source_ids else uid

    updated = replace(match, owner_user_id=moved(match.owner_user_id),
                      seats=tuple(replace(s, user_id=moved(s.user_id)) for s in match.seats),
                      timeouts=tuple(replace(t, user_id=moved(t.user_id)) for t in match.timeouts),
                      hidden_for_user_ids=frozenset(map(moved, match.hidden_for_user_ids)),
                      moves=match.moves if scalable else tuple(moves), pending_leave=None)
    store.put_match(updated)
    if match.invite_code:
        invite = store.get_invite(match.invite_code)
        if invite and invite.match_id == match.id and invite.created_by_user_id in source_ids:
            store.put_invite(replace(invite, created_by_user_id=target))
    if scalable:
        # A later regular-account purge must not delete the transferred board.
        ref = store.ref("matches", match.id)
        data = store.raw_get(ref)
        data["historical_participants"] = sorted(set(map(moved, data["historical_participants"])))
        store.raw_put(ref, data)
        platform._schedule_match(updated)
