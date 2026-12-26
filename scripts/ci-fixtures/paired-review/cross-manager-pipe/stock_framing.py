# Exact retained stock BrowserPipe definitions and byte cap.
# Source SHA-256: 61bb208a2f8dc275ed8b4a25e7ba1e9eb95d259bd7ad5d5c1bad151a87dfd837
import json
import os
import selectors
import time

MAX_REPLY_BYTES = 2_000_000

class PlaytestError(RuntimeError):
    pass

class BrowserPipe:
    """Bound the trusted host's line protocol. Nothing here is a model tool."""

    def __init__(self, reader, writer, *, timeout=30):
        self.reader = reader
        self.writer = writer
        self.timeout = timeout
        self.buffer = bytearray()

    def __call__(self, command):
        try:
            self.writer.write(json.dumps(command).encode() + b"\n")
            self.writer.flush()
            deadline = time.monotonic() + self.timeout
            with selectors.DefaultSelector() as selector:
                selector.register(self.reader, selectors.EVENT_READ)
                while True:
                    end = self.buffer.find(b"\n")
                    if end > MAX_REPLY_BYTES or len(self.buffer) > MAX_REPLY_BYTES:
                        raise PlaytestError("Browser reply exceeded its limit.")
                    if end >= 0:
                        response = json.loads(self.buffer[:end])
                        del self.buffer[:end + 1]
                        return response
                    remaining = deadline - time.monotonic()
                    if remaining <= 0 or not selector.select(remaining):
                        raise PlaytestError("Browser reply timed out.")
                    chunk = os.read(self.reader.fileno(), 65536)
                    if not chunk:
                        raise PlaytestError("Browser closed before providing a reply.")
                    self.buffer.extend(chunk)
        except (OSError, UnicodeError, ValueError) as exc:
            raise PlaytestError("Browser protocol failed.") from exc
