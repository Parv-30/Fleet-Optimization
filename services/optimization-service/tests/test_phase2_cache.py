"""Per-run caching of prediction/emissions calls (app/optimizer.py)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest

import app.optimizer as optimizer
from common.schemas import EmissionResponse, FuelType, OptimizationConstraints, PredictionResponse

START = datetime(2030, 1, 1, tzinfo=timezone.utc)
PINNED = OptimizationConstraints(vessel_id="CNT-MEGA-01", speed_knots=14.0, allowed_fuels=[FuelType.LNG])


class _NeverStores(dict):
    def __setitem__(self, key, value):
        pass


class _Clock:
    """Stands in for `datetime`: each now() is one hour after the last."""

    def __init__(self):
        self.calls = 0

    def now(self, tz=None):
        self.calls += 1
        return START + timedelta(hours=self.calls)


@pytest.fixture
def rpc():
    def predict(features, connection_params):
        return PredictionResponse(
            fuel_consumption=features.speed_knots * features.distance_km / 1000,
            operating_cost=features.cargo_tonnes,
            voyage_time=features.distance_km / features.speed_knots,
        )

    def emit(fuel_type, fuel_consumption, connection_params):
        return EmissionResponse(lifecycle_ghg=fuel_consumption * (1 + list(FuelType).index(fuel_type)))

    with patch.object(optimizer, "call_prediction_rpc", side_effect=predict) as prediction, patch.object(
        optimizer, "call_emissions_rpc", side_effect=emit
    ) as emissions:
        yield prediction, emissions


def _run(**kwargs):
    with patch.object(optimizer, "datetime", _Clock()):
        front = optimizer.run_optimization(**kwargs)
    return [c.model_dump() for c in front]


@pytest.mark.parametrize("seed", range(5))
@pytest.mark.parametrize("deadline_hours", [None, 900])
def test_results_are_identical_with_and_without_the_cache(rpc, seed, deadline_hours):
    constraints = None
    if deadline_hours is not None:
        constraints = OptimizationConstraints(delivery_deadline=START + timedelta(hours=deadline_hours))
    settings = dict(iterations=30, swarm_size=10, seed=seed, constraints=constraints)

    cached = _run(**settings)
    cached_calls = rpc[0].call_count
    with patch.object(optimizer, "_RunCache", _NeverStores):
        uncached = _run(**settings)

    assert cached == uncached
    assert rpc[0].call_count - cached_calls == 300
    assert cached_calls <= 300


def test_cache_lasts_one_run_only(rpc):
    prediction, emissions = rpc
    for run in (1, 2):
        optimizer.run_optimization(iterations=3, swarm_size=4, seed=1, constraints=PINNED)
        # One pinned vessel/speed/fuel: one call per route, then cache hits.
        assert prediction.call_count <= run * len(optimizer.resolve_search_space(PINNED).route_catalog)
        assert prediction.call_count >= run
        assert emissions.call_count <= prediction.call_count


def test_each_evaluation_is_still_scored_with_its_own_departure_time(rpc):
    constraints = PINNED.model_copy(update={"delivery_deadline": START + timedelta(hours=900)})
    with patch.object(optimizer, "evaluate_candidate", wraps=optimizer.evaluate_candidate) as score, patch.object(
        optimizer, "datetime", _Clock()
    ):
        optimizer.run_optimization(iterations=3, swarm_size=4, seed=1, constraints=constraints)

    departures = [call.kwargs["departure_time"] for call in score.call_args_list]
    assert len(departures) == len(set(departures)) == 12
    assert rpc[0].call_count < 12
