"""Single-owner RAM write-back adapter for an isolated Firestore client.

One executor owns cache and transaction state. A separate worker persists
accepted batches in order. Pending writes are visible to point reads and are
pinned until they flush. This opt-in adapter intentionally loses pending writes
on a crash and requires all writers for its namespace to use the same adapter.
"""

import copy
import logging
import queue
import threading
from collections import OrderedDict, deque
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass

from google.api_core.exceptions import Aborted, AlreadyExists, ServiceUnavailable
from google.cloud import firestore

from game_platform.read_cache import estimate_size

logger = logging.getLogger(__name__)
_MISS = object()


@dataclass
class _Pending:
    writes: dict
    size: int
    flushed: Future


class WriteBackFirestore:
    """A RAM commit makes one complete store operation visible at once."""

    def __init__(self, client, *, max_cache_bytes=64 * 1024 * 1024,
                 max_pending_bytes=64 * 1024 * 1024, flush_timeout=10):
        self.native = client
        self._cache = OrderedDict()
        self._cache_bytes = 0
        self._max_cache_bytes = max_cache_bytes
        self._max_pending_bytes = max_pending_bytes
        self._pending = deque()
        self._dirty = {}
        self._pending_bytes = 0
        self._active = set()
        self._transactions = threading.local()
        self._flush_timeout = flush_timeout
        self._owner = ThreadPoolExecutor(max_workers=1, thread_name_prefix="firestore-cache")
        self._flush_queue = queue.SimpleQueue()
        self._stopping = threading.Event()
        self._writer = threading.Thread(target=self._write, name="firestore-write-back", daemon=True)
        self._writer.start()

    def _run(self, operation, *args):
        return self._owner.submit(operation, *args).result()

    def _write(self):
        while not self._stopping.is_set():
            pending = self._flush_queue.get()
            if pending is None:
                return
            delay = 0.1
            while not self._stopping.is_set():
                try:
                    batch = self.native.batch()
                    for ref, value in pending.writes.values():
                        if value is None:
                            batch.delete(ref)
                        else:
                            batch.set(ref, value)
                    batch.commit()
                except Exception as error:
                    logger.warning("RAM write-back retry after %s", type(error).__name__)
                    self._stopping.wait(delay)
                    delay = min(delay * 2, 5)
                else:
                    pending.flushed.set_result(None)
                    break

    def _remember(self, path, value):
        size = len(path) + estimate_size(value)
        if path in self._cache:
            self._cache_bytes -= self._cache.pop(path)[1]
        if size <= self._max_cache_bytes:
            self._cache[path] = (value, size)
            self._cache_bytes += size
        while self._cache_bytes > self._max_cache_bytes:
            _, (_, evicted_size) = self._cache.popitem(last=False)
            self._cache_bytes -= evicted_size

    def _reap(self):
        while self._pending and self._pending[0].flushed.done():
            item = self._pending.popleft()
            self._pending_bytes -= item.size
            for path, (_, value) in item.writes.items():
                if self._dirty[path] is item:
                    del self._dirty[path]
                    self._remember(path, value)

    def _cached(self, path):
        if path in self._dirty:
            return self._dirty[path].writes[path][1]
        if path in self._cache:
            self._cache.move_to_end(path)
            return self._cache[path][0]
        return _MISS

    def _read(self, ref, kwargs):
        self._reap()
        value = self._cached(ref.path)
        if value is _MISS:
            value = ref.get(**kwargs).to_dict()
            self._remember(ref.path, value)
        return value

    def _read_for(self, ref, transaction, kwargs):
        if transaction is not None:
            if ref.path in transaction.writes:
                return transaction.writes[ref.path][1]
            transaction.reads.add(ref.path)
        return self._read(ref, kwargs)

    def _read_many(self, refs, transaction):
        self._reap()
        if transaction is not None:
            transaction.reads.update(ref.path for ref in refs)
        values = {ref.path: self._cached(ref.path) for ref in refs}
        if transaction is not None:
            values.update({path: data for path, (_, data) in transaction.writes.items() if path in values})
        missing = {ref.path: ref.native for ref in refs if values[ref.path] is _MISS}
        if missing:
            fetched = {row.reference.path: row.to_dict()
                       for row in self.native.get_all(list(missing.values()))}
            for path in missing:
                values[path] = fetched.get(path)
                self._remember(path, values[path])
        return [_Snapshot(ref, values[ref.path]) for ref in refs]

    def _publish(self, writes, transaction=None):
        if transaction is not None and transaction.changed:
            raise Aborted("Another operation changed the in-memory store")
        self._reap()
        size = sum(len(path) + estimate_size(value) for path, (_, value) in writes.items())
        if self._pending_bytes + size > self._max_pending_bytes:
            raise ServiceUnavailable("Firestore write-back queue is full")
        item = _Pending(writes, size, Future())
        collections = {path.rsplit("/", 1)[0] for path in writes}
        for other in self._active:
            if other is not transaction and (
                not other.reads.isdisjoint(writes) or not other.queries.isdisjoint(collections)
            ):
                other.changed = True
        self._pending_bytes += size
        self._pending.append(item)
        self._dirty.update(dict.fromkeys(writes, item))
        self._flush_queue.put(item)

    def _wait_for(self, pending):
        try:
            pending.flushed.result(timeout=self._flush_timeout)
        except TimeoutError:
            raise ServiceUnavailable("Firestore write-back has not caught up") from None
        self._reap()

    def _drain(self):
        if self._pending:
            self._wait_for(self._pending[-1])

    def _query(self, query, transaction, collection_path):
        # Firestore evaluates filters, ordering, and cursors. Keep that result
        # coherent by waiting for the last pending batch affecting this collection.
        self._reap()
        if transaction is not None:
            transaction.queries.add(collection_path)
        for pending in reversed(self._pending):
            if any(path.rsplit("/", 1)[0] == collection_path for path in pending.writes):
                self._wait_for(pending)
                break
        return [_Snapshot(_Document(self, row.reference), row.to_dict()) for row in query.stream()]

    def collection(self, name):
        return _Collection(self, self.native.collection(name), name)

    def transaction(self):
        return _Transaction(self)

    def get_all(self, refs, transaction=None):
        return self._run(self._read_many, list(refs), self._current_transaction(transaction))

    def _current_transaction(self, transaction=None):
        return transaction if transaction is not None else getattr(self._transactions, "current", None)

    def flush(self):
        self._run(self._drain)

    def close(self):
        try:
            self.flush()
        finally:
            self._stopping.set()
            self._flush_queue.put(None)
            self._owner.shutdown()
            self._writer.join(timeout=self._flush_timeout)


@dataclass
class _Snapshot:
    reference: "_Document"
    value: dict | None

    @property
    def exists(self):
        return self.value is not None

    @property
    def id(self):
        return self.reference.id

    def to_dict(self):
        return copy.deepcopy(self.value)


class _Document:
    def __init__(self, cache, native):
        self.cache, self.native = cache, native
        self.id, self.path = native.id, native.path

    def collection(self, name):
        return _Collection(self.cache, self.native.collection(name), f"{self.path}/{name}")

    def get(self, transaction=None, **kwargs):
        transaction = self.cache._current_transaction(transaction)
        return _Snapshot(self, self.cache._run(self.cache._read_for, self.native, transaction, kwargs))

    def set(self, value, merge=False):
        transaction = self.cache._current_transaction()
        if transaction is not None:
            if merge:
                existing = self.get().to_dict() or {}
                _merge(existing, value)
                value = existing
            transaction.set(self, value)
            return

        def save():
            if merge:
                existing = copy.deepcopy(self.cache._read(self.native, {}) or {})
                _merge(existing, value)
                return self.cache._publish({self.path: (self.native, existing)})
            return self.cache._publish({self.path: (self.native, copy.deepcopy(value))})
        return self.cache._run(save)

    def delete(self):
        transaction = self.cache._current_transaction()
        if transaction is not None:
            transaction.delete(self)
            return
        return self.cache._run(self.cache._publish, {self.path: (self.native, None)})


def _merge(target, updates):
    for field, value in updates.items():
        if value is firestore.DELETE_FIELD:
            target.pop(field, None)
        elif isinstance(value, dict) and value:
            child = target.get(field)
            if not isinstance(child, dict):
                child = {}
            _merge(child, value)
            target[field] = child
        else:
            target[field] = copy.deepcopy(value)


class _Query:
    def __init__(self, cache, native, collection_path):
        self.cache, self.native = cache, native
        self.collection_path = collection_path

    def where(self, *, filter):
        return _Query(self.cache, self.native.where(filter=filter), self.collection_path)

    def order_by(self, field, direction="ASCENDING"):
        return _Query(self.cache, self.native.order_by(field, direction=direction), self.collection_path)

    def limit(self, count):
        return _Query(self.cache, self.native.limit(count), self.collection_path)

    def start_after(self, cursor):
        if isinstance(cursor, _Snapshot):
            cursor = {**(cursor.to_dict() or {}), "__name__": cursor.reference}
        cursor = {field: value.native if isinstance(value, _Document) else value
                  for field, value in cursor.items()}
        return _Query(self.cache, self.native.start_after(cursor), self.collection_path)

    def stream(self, transaction=None):
        transaction = self.cache._current_transaction(transaction)
        return self.cache._run(self.cache._query, self.native, transaction, self.collection_path)


class _Collection(_Query):
    @property
    def id(self):
        return self.native.id

    def document(self, name):
        return _Document(self.cache, self.native.document(name))


class _Transaction:
    """Optimistic local validation over the store's existing unit of work."""

    id = None

    def __init__(self, cache):
        self.cache = cache
        self.in_progress = False
        self.writes = {}
        self.creates = set()
        self.reads = set()
        self.queries = set()
        self.changed = False

    def _begin(self, retry_id=None):
        self.cache._run(self.cache._active.add, self)
        self.cache._transactions.current = self
        self.in_progress = True

    @property
    def has_direct_writes(self):
        return bool(self.writes)

    def set(self, ref, value):
        self.writes[ref.path] = (ref.native, copy.deepcopy(value))

    def delete(self, ref):
        self.writes[ref.path] = (ref.native, None)

    def create(self, ref, value):
        self.set(ref, value)
        self.creates.add(ref.path)

    def _commit(self):
        def accept():
            for path in self.creates:
                if self.cache._read(self.writes[path][0], {}) is not None:
                    raise AlreadyExists(path)
            self.cache._publish(self.writes, self)
        self.cache._run(accept)
        self._clean_up()

    def _rollback(self):
        self._clean_up()

    def _clean_up(self):
        self.cache._run(self.cache._active.discard, self)
        self.cache._transactions.current = None
        self.writes = {}
        self.creates.clear()
        self.reads.clear()
        self.queries.clear()
        self.changed = False
        self.in_progress = False
