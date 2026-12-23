"""`via` on returned candidates, and equivalence of the front-0-only ranking
with the original full NSGA-II sort + pairwise deduplication."""

from __future__ import annotations

import random
from unittest.mock import patch

import pytest

from app.nsga2 import (
    _dedupe_key,
    _objectives_close,
    crowding_distance,
    fast_non_dominated_sort,
    get_pareto_front,
)
from app.optimizer import run_optimization
from common.schemas import (
    EmissionResponse,
    FuelType,
    ObjectiveValues,
    OptimizationCandidate,
    OptimizationConstraints,
    PredictionResponse,
)


def test_candidates_report_the_via_of_their_route():
    routes = [
        {"origin": "Mumbai", "destination": "Amsterdam", "distance_km": 11800.0, "via": "Suez Canal"},
        {"origin": "Mumbai", "destination": "Amsterdam", "distance_km": 20500.0, "via": "Cape of Good Hope"},
    ]
    with patch("app.optimizer.fetch_route_options", return_value=routes), patch(
        "app.optimizer.fetch_weather_samples", side_effect=ValueError("offline")
    ), patch(
        "app.optimizer.call_prediction_rpc",
        return_value=PredictionResponse(fuel_consumption=1.0, operating_cost=1.0, voyage_time=1.0),
    ), patch("app.optimizer.call_emissions_rpc", return_value=EmissionResponse(lifecycle_ghg=1.0)):
        front = run_optimization(
            iterations=4, swarm_size=8, seed=1,
            constraints=OptimizationConstraints(origin="Mumbai", destination="Amsterdam"),
        )

    expected = {"ROUTE-MUM-AMS-0": "Suez Canal", "ROUTE-MUM-AMS-1": "Cape of Good Hope"}
    assert front
    assert all(c.via == expected[c.route] for c in front)


def _original_get_pareto_front(candidates):
    fronts = fast_non_dominated_sort(candidates)
    if not fronts:
        return []
    kept = []
    for candidate in fronts[0]:
        if not any(
            _dedupe_key(candidate) == _dedupe_key(other) or _objectives_close(other.objectives, candidate.objectives)
            for other in kept
        ):
            kept.append(candidate)
    distances = crowding_distance(kept)
    return sorted(kept, key=lambda c: distances[id(c)], reverse=True)


def _population(seed: int, size: int) -> list[OptimizationCandidate]:
    rng = random.Random(seed)
    # Coarse value sets force ties, exact duplicates, signed zeros and
    # within-epsilon near-duplicates.
    levels = rng.choice([2, 4, 50])

    def value():
        return rng.randrange(levels) / levels + rng.choice([0.0, 0.0, 5e-10, 1e-8])

    population = []
    for _ in range(size):
        population.append(
            OptimizationCandidate(
                vessel=rng.choice("ABC"),
                route="R",
                speed=rng.choice([10.0, 10.0000001, 12.0, rng.uniform(8, 24)]),
                fuel=rng.choice([FuelType.HFO, FuelType.LNG]),
                objectives=ObjectiveValues(
                    fuel_consumption=value(),
                    operating_cost=value(),
                    lifecycle_ghg=value(),
                    reliability=rng.choice([0.0, -0.0, value()]),
                    cargo_satisfaction=value(),
                    fleet_utilization=value(),
                ),
            )
        )
    return population + population[: size // 10]


@pytest.mark.parametrize("seed", range(40))
def test_ranking_matches_the_original_implementation(seed):
    population = _population(seed, size=(seed % 8) * 40)
    expected = _original_get_pareto_front(population)
    actual = get_pareto_front(population)
    assert [id(c) for c in actual] == [id(c) for c in expected]


def test_ranking_still_requires_objectives():
    bare = OptimizationCandidate(vessel="A", route="R", speed=10.0, fuel=FuelType.HFO)
    with pytest.raises(ValueError):
        get_pareto_front([bare])
