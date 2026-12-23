"""RabbitMQ RPC CLIENT for calling prediction-service and
emissions-service from optimization-service's QPSO inner loop.

Mirrors the servers' own module structure (see
prediction-service/app/rpc_server.py and
emissions-service/app/rpc_server.py): the pure "build request bytes" /
"parse response bytes" logic is factored out from the blocking pika I/O,
so the request/response contract can be unit-tested with no broker at
all, while the actual `call_prediction_rpc` / `call_emissions_rpc`
functions do the real blocking RPC round-trip (standard RabbitMQ RPC
client pattern -- see
https://www.rabbitmq.com/tutorials/tutorial-six-python.html):

    1. Declare an exclusive, auto-generated "callback" reply queue.
    2. Publish the request to the well-known server queue
       ("prediction_rpc_queue" / "emissions_rpc_queue") with `reply_to`
       set to that callback queue and a fresh `correlation_id`.
    3. Consume from the callback queue until a message with the matching
       `correlation_id` arrives; that message's body is the response.

An optimization run makes many calls, so it passes an RpcSession (one
connection, channel and reply queue) in place of connection parameters and
closes it at the end. pika connections are not thread-safe: never share a
session between threads. Given plain connection parameters, a call opens a
session of its own and closes it when done.
"""

from __future__ import annotations

import json
import time
import uuid

from pydantic import ValidationError

from common.schemas import EmissionResponse, FuelType, PredictionResponse, ProcessedFeatures

PREDICTION_QUEUE_NAME = "prediction_rpc_queue"
EMISSIONS_QUEUE_NAME = "emissions_rpc_queue"

# Give up waiting for a reply after this many seconds -- protects the QPSO
# loop from hanging forever if a downstream RPC server is down.
DEFAULT_TIMEOUT_SECONDS = 10.0


class RpcTimeoutError(Exception):
    """Raised when no correlated response arrives within the timeout."""


class RpcErrorResponse(Exception):
    """Raised when the RPC server returned a JSON {"error": ...} body
    (see prediction-service's/emissions-service's handle_*_request
    functions) instead of a valid response."""


# ---------------------------------------------------------------------------
# Pure request/response (de)serialization -- unit-testable without pika.
# ---------------------------------------------------------------------------


def build_prediction_request(features: ProcessedFeatures) -> bytes:
    """ProcessedFeatures -> JSON bytes, matching prediction-service's
    rpc_server.handle_prediction_request's expected request body exactly."""
    return features.model_dump_json().encode("utf-8")


def parse_prediction_response(body: bytes) -> PredictionResponse:
    """JSON bytes -> PredictionResponse, or raises RpcErrorResponse if the
    server returned an {"error": ...} body instead."""
    _raise_if_error_body(body)
    return PredictionResponse.model_validate_json(body)


def build_emissions_request(fuel_type: FuelType, fuel_consumption: float) -> bytes:
    """(fuel_type, fuel_consumption) -> JSON bytes, matching
    emissions-service's rpc_server.handle_emissions_request's expected
    request body exactly (its EmissionRpcRequest / EmissionRequest shape:
    {"fuel_type": ..., "fuel_consumption": ...})."""
    return json.dumps({"fuel_type": fuel_type.value, "fuel_consumption": fuel_consumption}).encode("utf-8")


def parse_emissions_response(body: bytes) -> EmissionResponse:
    """JSON bytes -> EmissionResponse, or raises RpcErrorResponse if the
    server returned an {"error": ...} body instead."""
    _raise_if_error_body(body)
    return EmissionResponse.model_validate_json(body)


def _raise_if_error_body(body: bytes) -> None:
    """Both RPC servers return a JSON {"error": "..."} body (never raise)
    on a malformed request -- detect that shape before attempting to
    parse the body as the expected success-response model, so callers get
    a clear RpcErrorResponse instead of an opaque pydantic ValidationError."""
    try:
        parsed = json.loads(body)
    except (json.JSONDecodeError, ValueError):
        return  # not JSON at all; let the caller's model_validate_json raise naturally
    if isinstance(parsed, dict) and "error" in parsed:
        raise RpcErrorResponse(parsed["error"])


# ---------------------------------------------------------------------------
# Blocking pika I/O -- the actual RPC round-trip.
# ---------------------------------------------------------------------------


class RpcSession:
    """A lazily opened connection reused for consecutive RPC calls.

    `connection_params` is a pika.ConnectionParameters instance (or anything
    else pika.BlockingConnection accepts) -- passed through as-is so
    callers/tests control host/credentials/etc. Only a reply carrying the
    current call's correlation_id is accepted, so late replies to timed-out
    calls are discarded.
    """

    def __init__(self, connection_params) -> None:
        self._connection_params = connection_params
        self._connection = None
        self._channel = None
        self._callback_queue: str | None = None
        self._correlation_id: str | None = None
        self._response: bytes | None = None

    def __enter__(self) -> RpcSession:
        return self

    def __exit__(self, *exc_info) -> None:
        self.close()

    def _open(self) -> None:
        import pika  # imported lazily, mirrors the RPC servers' own lazy pika import

        self._connection = pika.BlockingConnection(self._connection_params)
        self._channel = self._connection.channel()
        self._callback_queue = self._channel.queue_declare(queue="", exclusive=True).method.queue
        self._channel.basic_consume(queue=self._callback_queue, on_message_callback=self._on_response, auto_ack=True)

    def _on_response(self, ch, method, props, body) -> None:
        if props.correlation_id == self._correlation_id:
            self._response = body

    def call(self, queue_name: str, request_body: bytes, timeout_seconds: float) -> bytes:
        """Publish the request and consume until the matching reply arrives
        (or raise RpcTimeoutError)."""
        import pika

        if self._channel is None:
            self._open()

        correlation_id = str(uuid.uuid4())
        self._correlation_id = correlation_id
        self._response = None

        self._channel.basic_publish(
            exchange="",
            routing_key=queue_name,
            properties=pika.BasicProperties(reply_to=self._callback_queue, correlation_id=correlation_id),
            body=request_body,
        )

        deadline = time.monotonic() + timeout_seconds
        while self._response is None:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise RpcTimeoutError(
                    f"no response from '{queue_name}' within {timeout_seconds}s (correlation_id={correlation_id})"
                )
            self._connection.process_data_events(time_limit=min(0.5, remaining))
        return self._response

    def close(self) -> None:
        connection, self._connection, self._channel = self._connection, None, None
        if connection is None:
            return
        try:
            connection.close()
        except Exception:  # already-dead connection; don't mask the run's own error
            pass


def _call_rpc(
    queue_name: str,
    request_body: bytes,
    connection_params,
    timeout_seconds: float,
) -> bytes:
    """One round-trip, on the caller's RpcSession if `connection_params` is
    one, otherwise on a connection opened and closed just for this call."""
    if isinstance(connection_params, RpcSession):
        return connection_params.call(queue_name, request_body, timeout_seconds)
    with RpcSession(connection_params) as session:
        return session.call(queue_name, request_body, timeout_seconds)


def call_prediction_rpc(
    features: ProcessedFeatures,
    connection_params,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> PredictionResponse:
    """Blocking RPC call to prediction-service's "prediction_rpc_queue".
    Raises RpcTimeoutError on timeout, RpcErrorResponse if the server
    reports a parse/validation error, or pydantic's ValidationError if the
    response body doesn't match PredictionResponse."""
    request_body = build_prediction_request(features)
    response_body = _call_rpc(PREDICTION_QUEUE_NAME, request_body, connection_params, timeout_seconds)
    return parse_prediction_response(response_body)


def call_emissions_rpc(
    fuel_type: FuelType,
    fuel_consumption: float,
    connection_params,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> EmissionResponse:
    """Blocking RPC call to emissions-service's "emissions_rpc_queue".
    Raises RpcTimeoutError on timeout, RpcErrorResponse if the server
    reports a parse/validation error, or pydantic's ValidationError if the
    response body doesn't match EmissionResponse."""
    request_body = build_emissions_request(fuel_type, fuel_consumption)
    response_body = _call_rpc(EMISSIONS_QUEUE_NAME, request_body, connection_params, timeout_seconds)
    return parse_emissions_response(response_body)
