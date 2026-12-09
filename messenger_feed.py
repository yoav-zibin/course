"""Bounded chronological pages shared by inbox, conversation and match sync."""
import time

PAGE = 24


def ref(store, stream, page=None):
    return store.ref("messenger_events", f"{stream}/{page if page is not None else 'head'}")


def append(store, stream, item):
    head = store.raw_get(ref(store, stream)) or {"page": 0, "items": []}
    rows = head["items"]
    stamp = max(time.time_ns() // 1000000, rows[-1]["stamp"] + 1 if rows else 0)
    number = head["page"]
    if len(rows) == PAGE:
        store.raw_put(ref(store, stream, number), head)
        number += 1
        rows = []
    store.raw_put(ref(store, stream), {"owner": stream.split("/")[1], "page": number, "items": [*rows, dict(item, stamp=stamp)]})
    return number


def read(store, stream, after=None, before=None):
    head = store.raw_get(ref(store, stream)) or {"page": 0, "items": []}
    def page(i):
        return head if i == head["page"] else store.raw_get(ref(store, stream, i))
    lo, hi = 0, head["page"]
    if after is not None and (not head["items"] or after >= head["items"][-1]["stamp"]):
        return {"items": [], "older": None, "more": False,
                "latest": head["items"][-1]["stamp"] if head["items"] else 0}
    if after is not None:
        while lo < hi:
            mid = (lo + hi) // 2
            if page(mid)["items"][-1]["stamp"] <= after:
                lo = mid + 1
            else:
                hi = mid
        number = lo
    else:
        number = hi if before is None else min(hi, max(0, before - 1))
    rows = [r for r in page(number)["items"] if after is None or r["stamp"] > after]
    return {"items": rows, "older": number or None, "more": number < head["page"],
            "latest": head["items"][-1]["stamp"] if head["items"] else 0}
