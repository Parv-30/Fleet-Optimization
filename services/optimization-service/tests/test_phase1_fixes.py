"""Tests for the phase 1 logic fixes (docs/superpowers/specs/2026-12-23-revamp-design.md):
route_via, vessel capacity, prediction/emission on results, run limits,
non-blocking /optimize, and RabbitMQ connection reuse. No broker or other
service needed."""

from __future__ import annotations

import asyncio
import threading
from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

from app.fleet_catalog import FLEET_CATALOG
from app.main import app
from app.optimizer import resolve_search_space, run_optimization
from app.rpc_client import RpcSession, RpcTimeoutError, call_emissions_rpc
from app.weather_client import fetch_weather_samples
from common.schemas import (
    EmissionResponse,
    FuelType,
    OptimizationConstraints,
    PredictionResponse,
    VesselType,
)

PREDICTION = PredictionResponse(fuel_consumption=120.0, operating_cost=45000.0, voyage_time=96.0)
EMISSION = EmissionResponse(lifecycle_ghg=600.0)

ROUTES = [
    {"origin": "Mumbai", "destination": "Amsterdam", "distance_km": 11800.0, "via": "Suez Canal"},
    {"origin": "Mumbai", "destination": "Amsterdam", "distance_km": 20500.0, "via": "Cape of Good Hope"},
]


@pytest.fixture(autouse=True)
def _no_network():
    with patch("app.optimizer.fetch_route_options", return_value=ROUTES), patch(
        "app.optimizer.fetch_weather_samples", side_effect=ValueError("offline")
    ):
        yield


@pytest.fixture
def mock_rpc():
    with patch("app.optimizer.call_prediction_rpc", return_value=PREDICTION), patch(
        "app.optimizer.call_emissions_rpc", return_value=EMISSION
    ):
        yield


def _post(body: dict):
    return TestClient(app).post("/optimize", json={"iterations": 2, "swarm_size": 4, "seed": 1, **body})


# --- route_via ---------------------------------------------------------------


def test_route_via_narrows_to_that_option_and_keeps_its_route_id():
    space = resolve_search_space(
        OptimizationConstraints(origin="Mumbai", destination="Amsterdam", route_via="Cape of Good Hope")
    )
    assert [(r.route_id, r.via) for r in space.route_catalog] == [("ROUTE-MUM-AMS-1", "Cape of Good Hope")]
    assert space.route.pinned


def test_unknown_route_via_returns_422(mock_rpc):
    response = _post({"constraints": {"origin": "Mumbai", "destination": "Amsterdam", "route_via": "Panama"}})
    assert response.status_code == 422
    assert "Panama" in response.json()["detail"]


def test_route_via_without_origin_destination_has_no_effect(mock_rpc):
    assert _post({"constraints": {"route_via": "Panama"}}).status_code == 200


def test_route_via_is_passed_to_the_weather_fetch(mock_rpc):
    constraints = {"origin": "Mumbai", "destination": "Amsterdam", "route_via": "Cape of Good Hope"}
    with patch("app.optimizer.fetch_weather_samples", return_value=[]) as fetch:
        assert _post({"constraints": constraints}).status_code == 200
    fetch.assert_called_once_with("Mumbai", "Amsterdam", via="Cape of Good Hope")


@pytest.mark.parametrize(
    "via, expected",
    [
        (None, {"origin": "Mumbai", "destination": "Amsterdam"}),
        ("Suez Canal", {"origin": "Mumbai", "destination": "Amsterdam", "via": "Suez Canal"}),
    ],
)
def test_weather_client_sends_via_only_when_given(via, expected):
    response = MagicMock(status_code=200)
    response.json.return_value = []
    with patch("httpx.Client.get", return_value=response) as get:
        fetch_weather_samples("Mumbai", "Amsterdam", via=via)
    assert get.call_args.kwargs["params"] == expected


# --- capacity ----------------------------------------------------------------


def test_cargo_excludes_vessels_that_are_too_small():
    space = resolve_search_space(OptimizationConstraints(cargo_tonnes=200000.0))
    capacities = sorted(space.vessel_catalog[i].capacity_tonnes for i in space.vessel.indices)
    assert capacities == [200000.0, 280000.0, 350000.0]


def test_cargo_narrows_within_pinned_vessel_type():
    space = resolve_search_space(
        OptimizationConstraints(vessel_type=VesselType.CONTAINER, cargo_tonnes=50000.0)
    )
    assert [space.vessel_catalog[i].vessel_id for i in space.vessel.indices] == ["CNT-MEGA-01"]
    assert space.vessel.pinned


@pytest.mark.parametrize(
    "constraints",
    [
        {"cargo_tonnes": 400000},
        {"vessel_id": FLEET_CATALOG[0].vessel_id, "cargo_tonnes": 50000},
        {"vessel_type": "ro_ro", "cargo_tonnes": 60000},
    ],
)
def test_no_vessel_large_enough_returns_422(mock_rpc, constraints):
    response = _post({"constraints": constraints})
    assert response.status_code == 422
    assert "capacity" in response.json()["detail"].lower()


# --- prediction / emission on results ----------------------------------------


def test_candidates_carry_their_own_prediction_and_emission():
    def predict(features, connection_params):
        return PredictionResponse(
            fuel_consumption=features.speed_knots * 10,
            operating_cost=features.cargo_tonnes,
            voyage_time=features.distance_km / features.speed_knots,
        )

    def emit(fuel_type, fuel_consumption, connection_params):
        return EmissionResponse(lifecycle_ghg=fuel_consumption * 3)

    with patch("app.optimizer.call_prediction_rpc", side_effect=predict), patch(
        "app.optimizer.call_emissions_rpc", side_effect=emit
    ):
        front = run_optimization(iterations=4, swarm_size=8, seed=1)

    assert front
    for c in front:
        assert c.prediction.fuel_consumption == c.objectives.fuel_consumption == c.speed * 10
        assert c.prediction.operating_cost == c.objectives.operating_cost
        assert c.emission.lifecycle_ghg == c.objectives.lifecycle_ghg


# --- run limits --------------------------------------------------------------


@pytest.mark.parametrize("body", [{"iterations": 201}, {"swarm_size": 101}, {"iterations": 0}, {"swarm_size": 0}])
def test_run_settings_outside_limits_are_rejected(body):
    with patch("app.main.run_optimization", return_value=[]) as run:
        assert _post(body).status_code == 422
    run.assert_not_called()


def test_run_settings_at_limits_are_accepted():
    with patch("app.main.run_optimization", return_value=[]):
        assert _post({"iterations": 200, "swarm_size": 100}).status_code == 200


# --- /optimize does not block the service ------------------------------------


def test_health_answers_while_optimize_is_running():
    release = threading.Event()
    released_by_health = []

    def slow_run(**kwargs):
        released_by_health.append(release.wait(timeout=5))
        return []

    async def scenario():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            running = asyncio.create_task(client.post("/optimize", json={}))
            await asyncio.sleep(0.05)
            assert (await client.get("/health")).status_code == 200
            release.set()
            assert (await running).status_code == 200

    with patch("app.main.run_optimization", side_effect=slow_run):
        asyncio.run(scenario())

    assert released_by_health == [True]


# --- connection reuse --------------------------------------------------------


class _FakeBroker:
    """Stand-in for the `pika` module. `replies(routing_key, correlation_id)`
    returns the (correlation_id, body) messages delivered after a publish."""

    def __init__(self, replies=None):
        self.connections = []
        self.replies = replies or self._answer

    @staticmethod
    def _answer(routing_key, correlation_id):
        model = PREDICTION if routing_key == "prediction_rpc_queue" else EMISSION
        return [(correlation_id, model.model_dump_json().encode())]

    def ConnectionParameters(self, **kwargs):
        return object()

    def BasicProperties(self, reply_to=None, correlation_id=None):
        return MagicMock(reply_to=reply_to, correlation_id=correlation_id)

    def BlockingConnection(self, params):
        connection, channel, inbox, consumer = MagicMock(), MagicMock(), [], []
        connection.channel.return_value = channel
        channel.queue_declare.return_value.method.queue = "callback"
        channel.basic_consume.side_effect = lambda queue, on_message_callback, auto_ack: consumer.append(
            on_message_callback
        )
        channel.basic_publish.side_effect = lambda exchange, routing_key, properties, body: inbox.extend(
            self.replies(routing_key, properties.correlation_id)
        )

        def process(time_limit=None):
            while inbox:
                correlation_id, body = inbox.pop(0)
                consumer[0](channel, MagicMock(), MagicMock(correlation_id=correlation_id), body)

        connection.process_data_events.side_effect = process
        self.connections.append(connection)
        return connection


def test_one_connection_per_run_closed_afterwards():
    broker = _FakeBroker()
    with patch.dict("sys.modules", {"pika": broker}):
        run_optimization(iterations=3, swarm_size=4, seed=1)
        assert len(broker.connections) == 1
        run_optimization(iterations=1, swarm_size=2, seed=1)

    assert len(broker.connections) == 2  # runs never share a connection
    for connection in broker.connections:
        connection.close.assert_called_once()


def test_connection_closed_when_run_fails():
    broker = _FakeBroker(replies=lambda routing_key, correlation_id: [(correlation_id, b'{"error": "boom"}')])
    with patch.dict("sys.modules", {"pika": broker}), pytest.raises(Exception, match="boom"):
        run_optimization(iterations=1, swarm_size=2, seed=1)
    broker.connections[0].close.assert_called_once()


def test_stale_and_timed_out_replies_are_discarded():
    sent = []

    def replies(routing_key, correlation_id):
        sent.append(correlation_id)
        if len(sent) == 1:
            return []  # first request times out; its reply arrives late
        late = EmissionResponse(lifecycle_ghg=1.0).model_dump_json().encode()
        return [(sent[0], late), (correlation_id, EMISSION.model_dump_json().encode())]

    broker = _FakeBroker(replies=replies)
    with patch.dict("sys.modules", {"pika": broker}), RpcSession(object()) as session:
        with pytest.raises(RpcTimeoutError):
            call_emissions_rpc(FuelType.HFO, 1.0, session, timeout_seconds=0.05)
        assert call_emissions_rpc(FuelType.HFO, 1.0, session) == EMISSION

    assert len(broker.connections) == 1
