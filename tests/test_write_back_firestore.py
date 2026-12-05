"""Exercise the RAM-first Firestore pilot through the real query store."""

from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest

from game_platform.query_store import QueryStore
from game_platform.service import ConflictError
from game_platform.tests.fake_firestore import FakeClient
from game_platform.write_back_firestore import WriteBackFirestore


class PausedFirestore(FakeClient):
    def __init__(self):
        super().__init__()
        self.entered_commit = Event()
        self.allow_commit = Event()
        self.docs["writeback_meta/schema"] = {"version": 1}

    def batch(self):
        batch = super().batch()
        commit = batch.commit

        def paused_commit():
            self.entered_commit.set()
            if not self.allow_commit.wait(timeout=5):
                raise TimeoutError("Test did not release Firestore")
            commit()

        batch.commit = paused_commit
        return batch


@pytest.fixture
def ram_store():
    client = PausedFirestore()
    cache = WriteBackFirestore(client, max_cache_bytes=300)
    store = QueryStore(cache, namespace="writeback")
    try:
        yield store, cache, client
    finally:
        client.allow_commit.set()
        store.close()
        cache.close()


def test_accepts_whole_operation_in_ram_and_flushes_batches_in_order(ram_store):
    store, cache, remote = ram_store
    first = store.ref("meta", "first")
    second = store.ref("meta", "second")
    with store.atomic():
        store.raw_put(first, {"value": "first version"})
        store.raw_put(second, {"value": "another record"})
    assert remote.entered_commit.wait(timeout=5)
    assert first.path not in remote.docs
    assert second.path not in remote.docs
    assert list(store.collection("games").stream()) == []
    with store.atomic():
        assert store.raw_get(first) == {"value": "first version"}
        assert store.raw_get(second) == {"value": "another record"}
        store.raw_put(first, {"value": "newer version"})
        store.raw_put(second, None)
    assert first.get().to_dict() == {"value": "newer version"}
    assert not second.get().exists
    remote.allow_commit.set()
    cache.flush()
    assert remote.docs[first.path] == {"value": "newer version"}
    assert second.path not in remote.docs
    assert {row.id for row in store.collection("meta").stream()} == {"schema", first.id}


def test_rejects_an_operation_that_read_an_older_local_revision(ram_store):
    store, _, _ = ram_store
    ref = store.ref("meta", "shared")
    store.raw_put(ref, {"turn": 0})
    with ThreadPoolExecutor(max_workers=1) as concurrent_writer:
        with pytest.raises(ConflictError, match="concurrent update"):
            with store.atomic():
                assert store.raw_get(ref) == {"turn": 0}
                concurrent_writer.submit(store.raw_put, ref, {"turn": 1}).result(timeout=5)
                store.raw_put(ref, {"turn": 2})
    assert ref.get().to_dict() == {"turn": 1}


def test_direct_reference_writes_roll_back_with_the_store_operation(ram_store):
    store, cache, remote = ram_store
    ref = store.ref("meta", "direct")
    with pytest.raises(ValueError, match="roll back"):
        with store.atomic():
            ref.set({"state": "provisional"})
            ref.set({"extra": True}, merge=True)
            assert ref.get().to_dict() == {"state": "provisional", "extra": True}
            raise ValueError("roll back")
    assert not ref.get().exists
    with store.atomic():
        ref.set({"state": "accepted"})
    assert ref.get().to_dict() == {"state": "accepted"}
    remote.allow_commit.set()
    cache.flush()
    assert remote.docs[ref.path] == {"state": "accepted"}
