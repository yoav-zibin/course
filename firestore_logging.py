"""Record native Firestore RPC attempts, including SDK retries and background I/O."""

import atexit
import logging
from logging.handlers import QueueListener
from queue import SimpleQueue

import grpc
from google.cloud import firestore
from google.cloud.firestore_v1.services.firestore import client as firestore_service
from google.cloud.firestore_v1.services.firestore.transports.grpc import FirestoreGrpcTransport

from game_platform.observability import JsonFormatter, REQUEST_ID

logger = logging.getLogger("game_platform.firestore")
_records = SimpleQueue()


class _Sink(logging.Handler):
    def emit(self, record):
        if logger.hasHandlers():
            logger.handle(record)
        else:
            # Standalone maintenance commands may have no logging configuration.
            _stderr.handle(record)


_stderr = logging.StreamHandler()
_stderr.setFormatter(JsonFormatter())
_listener = QueueListener(_records, _Sink())
_listener.start()
atexit.register(_listener.stop)


def log_firestore_attempt(method, request=None):
    method = method.rsplit("/", 1)[-1]
    fields = {"rpc": method}
    if request_id := REQUEST_ID.get():
        fields["request_id"] = request_id
    if method in {"Commit", "BatchWrite", "Write", "CreateDocument", "UpdateDocument", "DeleteDocument"}:
        kind = "write"
        fields["document_count"] = len(request.writes) if hasattr(request, "writes") else 1
    elif method in {"BeginTransaction", "Rollback"}:
        kind = "transaction"
    else:
        kind = "read"
        if method == "BatchGetDocuments":
            fields["document_count"] = len(request.documents)
        elif method == "GetDocument":
            fields["document_count"] = 1
    event = "firestore_" + kind
    # Create the record on the calling thread to preserve dispatch time.
    # The listener owns all formatting, file, and journal I/O.
    record = logger.makeRecord(logger.name, logging.INFO, __file__, 0, event, (), None,
                               extra={"_event": event, "_fields": fields})
    _records.put(record)


class _Interceptor(grpc.UnaryUnaryClientInterceptor, grpc.UnaryStreamClientInterceptor,
                   grpc.StreamStreamClientInterceptor):
    def intercept_unary_unary(self, continuation, details, request):
        log_firestore_attempt(details.method, request)
        return continuation(details, request)

    intercept_unary_stream = intercept_unary_unary

    def intercept_stream_stream(self, continuation, details, requests):
        def logged_requests():
            for request in requests:
                log_firestore_attempt(details.method, request)
                yield request

        return continuation(details, logged_requests())


class _Transport(FirestoreGrpcTransport):
    def __init__(self, *, channel, **kwargs):
        super().__init__(channel=grpc.intercept_channel(channel, _Interceptor()), **kwargs)


class LoggedFirestoreClient(firestore.Client):
    @property
    def _firestore_api(self):
        # Keep the SDK's emulator, credentials, channel options and lazy initialization.
        return self._firestore_api_helper(_Transport, firestore_service.FirestoreClient, firestore_service)
