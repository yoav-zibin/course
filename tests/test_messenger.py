"""Messenger delivery, incremental reads, contact discovery and blocking."""
import uuid
from game_platform.tests.fake_firestore import query_store
from game_platform.tests.helpers import Api
from game_platform.messenger_feed import PAGE


def test_chat_call_block_and_unblock():
    api = Api(store=query_store("messenger"))
    alice, bob = [api.new_user(name) for name in ("Alice", "Bob")]
    room = api.ok("POST", "/messenger/rooms", as_user=alice, json={"members": [bob]})
    path = "/messenger/rooms/" + room["id"]
    text = {"kind": "text", "text": "Ready to play?", "nonce": str(uuid.uuid4())}
    api.ok("POST", path, as_user=alice, json=text)
    api.ok("POST", path, as_user=alice, json=text)
    first = api.ok("GET", path, as_user=bob)
    assert [m["text"] for m in first["items"]] == [text["text"]]
    delta = path + "?after=" + str(first["latest"])
    assert not api.ok("GET", delta, as_user=bob)["items"]
    block = "/messenger/blocks/" + alice
    api.ok("PUT", block, as_user=bob)
    blocked = {**text, "nonce": str(uuid.uuid4())}
    assert api.request("POST", path, as_user=alice, json=blocked).status_code == 403
    assert not api.ok("GET", delta, as_user=bob)["items"]
    api.ok("PUT", block + "?blocked=false", as_user=bob)
    call_id = str(uuid.uuid4())
    api.ok("POST", path, as_user=alice, json={"kind": "video", "nonce": call_id})
    call = f"{path}/calls/{call_id}"
    for uid in (alice, bob):
        assert api.ok("POST", call + "/join", as_user=uid)["iceServers"]
    assert len(api.ok("GET", call, as_user=alice)["peers"]) == 2
    api.ok("DELETE", call, as_user=bob)
    assert api.ok("GET", call, as_user=alice)["peers"] == [alice]
    assert [i["kind"] for i in api.ok("GET", delta, as_user=bob)["items"]] == ["video"]


def test_timestamp_page_boundaries():
    from game_platform.messenger_feed import append, read
    store = query_store("timeline")
    for i in range(PAGE * 2 + 3):
        append(store, "inbox/player", {"id": i})
    latest = read(store, "inbox/player")
    assert len(latest["items"]) == 3
    middle = read(store, "inbox/player", before=latest["older"])
    cursor = middle["items"][-1]["stamp"]
    assert read(store, "inbox/player", after=cursor)["items"] == latest["items"]
    assert read(store, "inbox/player", after=latest["latest"])["items"] == []


def test_contact_import_returns_only_matched_verified_identifiers():
    api = Api(store=query_store("contacts"))
    me = api.new_user("Guest")
    friend, _ = api.platform.login_with_linked_account(kind="phone", identifier="+12125550123", display_name="Friend")
    api.platform.login_with_linked_account(kind="email", identifier="friend@example.test",
                                          display_name="Friend", as_user_id=friend.id)
    body = {"identifiers": ["+12125550123", "FRIEND@example.test", "unregistered@example.test"]}
    rows = api.ok("POST", "/messenger/contacts", as_user=me, json=body)
    assert {r["identifier"] for r in rows} == {"+12125550123", "friend@example.test"}
    assert {r["id"] for r in rows} == {friend.id}
