"""Process-wide cache of bytecode produced by the running QuickJS build."""

from collections import OrderedDict
from sys import getsizeof
from threading import Lock

import quickjs


_MAX_CACHE_BYTES = 64 * 1024 * 1024
# Count source and bytecode bytes as well as bounding entry overhead.
_MAX_CACHE_ENTRIES = 4096
_cache: OrderedDict[str, bytes] = OrderedDict()
_cache_bytes = 0
_cache_lock = Lock()


def eval_cached(context: quickjs.Context, source: str):
    """Evaluate exact source in a caller-owned context, reusing only bytecode."""
    global _cache_bytes

    with _cache_lock:
        bytecode = _cache.get(source)
        if bytecode is not None:
            _cache.move_to_end(source)

    if bytecode is None:
        # Compile within the caller's limits. Other games can hit the cache
        # or compile their source while this compilation runs.
        try:
            bytecode = context.compile(source)
        except quickjs.JSException:
            # Serializing bytecode can run out of space even when ordinary
            # source evaluation would fit. Compilation never ran the script.
            return context.eval(source)

        size = getsizeof(source) + getsizeof(bytecode)
        with _cache_lock:
            if source in _cache:
                _cache.move_to_end(source)
            elif size <= _MAX_CACHE_BYTES:
                while (
                    _cache_bytes + size > _MAX_CACHE_BYTES
                    or len(_cache) >= _MAX_CACHE_ENTRIES
                ):
                    old_source, old_bytecode = _cache.popitem(last=False)
                    _cache_bytes -= getsizeof(old_source) + getsizeof(old_bytecode)
                _cache[source] = bytecode
                _cache_bytes += size

    return context.eval_bytecode(bytecode)
