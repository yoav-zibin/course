"""Per-user visible match IDs, ordered by the same keys as the legacy query."""

import json

FIELD = "match_ids"
LEAF_SIZE = 128
BACKFILL_PAGE = 64


def new_index():
    return {"ready": True, "entries": {}}


def _child(user, prefix):
    return user.collection(FIELD).document(prefix)


def _edit(store, user, node, prefix, match_key, entry):
    if "children" in node:
        child_prefix = match_key[:len(prefix) + 1]
        child_ref = _child(user, child_prefix)
        children = node["children"]
        if entry is None and child_prefix not in children:
            return node
        old_child = store.raw_get(child_ref) or {"entries": {}}
        child = _edit(store, user, old_child, child_prefix, match_key, entry)
        if child is old_child:
            return node
        if child.get("children") or child.get("entries"):
            store.raw_put(child_ref, child)
            if child_prefix not in children:
                return {**node, "children": sorted([*children, child_prefix])}
            return node
        store.raw_put(child_ref, None)
        return {**node, "children": [key for key in children if key != child_prefix]}
    entries = node.get("entries", {})
    if entries.get(match_key) == entry:
        return node
    updated = dict(entries)
    if entry is None:
        updated.pop(match_key, None)
    else:
        updated[match_key] = entry
    if len(updated) <= LEAF_SIZE:
        return {**node, "entries": updated}
    groups = {}
    for key, value in updated.items():
        child_prefix = key[:len(prefix) + 1]
        groups.setdefault(child_prefix, {})[key] = value
    for child_prefix, group in groups.items():
        if len(group) <= LEAF_SIZE:
            store.raw_put(_child(user, child_prefix), {"entries": group})
            continue
        # A concentrated prefix can split more than once.
        last = next(reversed(group))
        child = _edit(store, user, {"entries": {k: v for k, v in group.items() if k != last}},
                      child_prefix, last, group[last])
        store.raw_put(_child(user, child_prefix), child)
    return {**{key: value for key, value in node.items() if key != "entries"},
            "children": sorted(groups)}


def _value(data):
    if not data.get("status") or not data.get("game_id"):
        return None
    match_id = data.get("id") or json.loads(data["json"])["id"]
    return [match_id, data["status"], data["game_id"]]


def _visible(data):
    if not data or data.get("tombstone"):
        return set()
    return set(data.get("visible_to", ()))


def update_match(store, match_key, before, after):
    old_users, new_users = _visible(before), _visible(after)
    if old_users == new_users and (
        not new_users or all(before.get(field) == after.get(field) for field in ("status", "game_id"))
    ):
        return
    entry = _value(after) if new_users else None
    for user_id in sorted(old_users | new_users):
        user = store.ref("users", user_id)
        data = store.raw_get(user)
        if not data or data.get("tombstone"):
            continue
        root = data.get(FIELD) or {"ready": False, "entries": {}}
        updated = _edit(store, user, root, "", match_key, entry if user_id in new_users else None)
        if updated is not root:
            store.raw_put(user, {**data, FIELD: updated})


def load(store, user_id):
    """Advance legacy backfill by one page. A partial index never serves reads."""
    user = store.ref("users", user_id)
    data = store.raw_get(user)
    if not data or data.get("tombstone"):
        return user, None
    root = data.get(FIELD)
    if root and root.get("ready"):
        return user, root
    with store.atomic():
        data = store.raw_get(user)
        if not data or data.get("tombstone"):
            return user, None
        root = data.get(FIELD) or {"ready": False, "entries": {}}
        if root.get("ready"):
            return user, root
        docs = store._query("matches", [("visible_to", "array_contains", user_id)],
                            after=root.get("backfill_after"), limit=BACKFILL_PAGE)
        for doc in docs:
            row = doc.to_dict()
            if user_id in _visible(row) and (entry := _value(row)):
                root = _edit(store, user, root, "", doc.id, entry)
        if len(docs) == BACKFILL_PAGE:
            root = {**root, "backfill_after": docs[-1].id}
        else:
            root = {**root, "ready": True}
            root.pop("backfill_after", None)
        store.raw_put(user, {**data, FIELD: root})
        return user, root if root["ready"] else None


def entries(store, user, node, *, after=None, status=None, game_id=None):
    for prefix in node.get("children", ()):
        if after and prefix < after[:len(prefix)]:
            continue
        child = store.raw_get(_child(user, prefix))
        if child:
            yield from entries(store, user, child, after=after, status=status, game_id=game_id)
    for key, (_, match_status, match_game) in sorted(node.get("entries", {}).items()):
        if (not after or key > after) and (status is None or match_status == status) and (
            game_id is None or match_game == game_id
        ):
            yield key


def prune_one_branch(store, user_id):
    """Remove one leaf and any empty parents while keeping a deletion checkpoint."""
    user = store.ref("users", user_id)
    data = store.raw_get(user) or {}
    root = data.get(FIELD, {})
    if not root.get("children"):
        return 0

    def prune(node):
        prefix, *siblings = node["children"]
        ref = _child(user, prefix)
        child = store.raw_get(ref) or {}
        removed = 0
        if child.get("children"):
            child, removed = prune(child)
            if child["children"]:
                store.raw_put(ref, child)
                return node, removed
        store.raw_put(ref, None)
        return {**node, "children": siblings}, removed + 1

    updated, removed = prune(root)
    store.raw_put(user, {**data, FIELD: updated})
    return removed
