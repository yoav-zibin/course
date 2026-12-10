"""Record native Firestore RPC attempts, including SDK retries and background I/O."""

import atexit
import hashlib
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


def _document_target(name):
    path = name.partition("/documents/")[2]
    parent, _, _ = path.rpartition("/")
    collection = parent.rsplit("/", 1)[-1]
    return {"collection": collection, "path_sha256": hashlib.sha256(path.encode()).hexdigest()}


def _targets(method, request):
    if method == "BatchGetDocuments":
        return [_document_target(name) for name in request.documents]
    if method in {"Commit", "BatchWrite", "Write"}:
        return [_document_target(name) for write in request.writes
                if (name := write.update.name or write.delete or write.transform.document)]
    if method in {"GetDocument", "DeleteDocument"}:
        return [_document_target(request.name)]
    if method == "CreateDocument" and request.document_id:
        return [_document_target(f"{request.parent}/{request.collection_id}/{request.document_id}")]
    if method == "UpdateDocument":
        return [_document_target(request.document.name)]
    return []


def log_firestore_attempt(method, request=None, *, document_name=None):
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
    documents = [_document_target(document_name)] if document_name else _targets(method, request)
    if documents:
        fields["documents"] = documents
    if method in {"RunQuery", "PartitionQuery", "RunAggregationQuery"}:
        query = request.structured_aggregation_query if method == "RunAggregationQuery" else request
        fields["collections"] = [item.collection_id for item in query.structured_query.from_]
    elif method in {"CreateDocument", "ListDocuments"}:
        fields["collections"] = [request.collection_id]
    event = "firestore_" + kind
    # Create the record on the calling thread to preserve dispatch time.
    # The listener owns all formatting, file, and journal I/O.
    record = logger.makeRecord(logger.name, logging.INFO, __file__, 0, event, (), None,
                               extra={"_event": event, "_fields": fields})
    _records.put(record)


class _Interceptor(grpc.UnaryUnaryClientInterceptor, grpc.UnaryStreamClientInterceptor,
                   grpc.StreamStreamClientInterceptor):
    def __init__(self, record):
        self.record = record

    def intercept_unary_unary(self, continuation, details, request):
        self.record(details.method, request)
        return continuation(details, request)

    intercept_unary_stream = intercept_unary_unary

    def intercept_stream_stream(self, continuation, details, requests):
        def logged_requests():
            for request in requests:
                self.record(details.method, request)
                yield request

        return continuation(details, logged_requests())


class _Transport(FirestoreGrpcTransport):
    def __init__(self, *, channel, **kwargs):
        super().__init__(channel=grpc.intercept_channel(channel, _Interceptor(self.record)), **kwargs)


class LoggedFirestoreClient(firestore.Client):
    operation_logger = staticmethod(log_firestore_attempt)

    @property
    def _firestore_api(self):
        # Keep the SDK's emulator, credentials, channel options and lazy initialization.
        if self._firestore_api_internal is None:
            class Transport(_Transport):
                record = staticmethod(lambda method, request: self.operation_logger(method, request))

            self._firestore_api_helper(Transport, firestore_service.FirestoreClient, firestore_service)
        return self._firestore_api_internal


def drain_firestore_logs():
    """Flush queued events before the slot worker uses os._exit."""
    _listener.stop()
    atexit.unregister(_listener.stop)
