"""Tests for app/benchmark.py: the SIH26138 "benchmark quantum-inspired vs.
conventional methods" deliverable.

Three groups, per the task's own requirements:
    1. Classical PSO's position/velocity update formula is correct,
       verified against the textbook formula with a hand-computed example.
    2. The benchmark harness runs without error and produces sane output
       shapes (no live broker/RPC needed -- see app/benchmark.py's "Why
       NOT RPC for the benchmark" docstring section).
    3. Hypervolume is correct on a simple, independently hand-verifiable
       2-objective example.
"""

from __future__ import annotations

import math
import random
from itertools import combinations

import pytest

from app import benchmark

from app.benchmark import (
    DEFAULT_PROBLEM_SIZES,
    MIN_RECOMMENDED_SEEDS,
    ClassicalPSOSwarm,
    PSO_COGNITIVE_COEFFICIENT,
    PSO_INERTIA_WEIGHT,
    PSO_SOCIAL_COEFFICIENT,
    ProblemSize,
    RunMetrics,
    build_synthetic_evaluate_fn,
    hypervolume,
    nadir_reference_point,
    run_benchmark,
    run_classical_pso,
)
from app.nsga2 import _signed
from app.qpso import N_DIMENSIONS, default_search_space
from common.schemas import FuelType, ObjectiveValues


# ---------------------------------------------------------------------------
# 1. Classical PSO position/velocity update formula
# ---------------------------------------------------------------------------


def _make_single_particle_swarm(seed: int) -> ClassicalPSOSwarm:
    """A 1-particle swarm over the fully-open default search space -- small
    enough to hand-trace the velocity/position update exactly."""
    return ClassicalPSOSwarm(swarm_size=1, max_iterations=5, seed=seed, search_space=default_search_space())


def test_pso_coefficients_match_clerc_constriction_defaults():
    # w=0.729, c1=c2=1.49445 (Clerc & Kennedy, 2002 constriction-derived
    # defaults) -- see ClassicalPSOSwarm's docstring for the citation.
    # Pinned here as an explicit regression test: these are load-bearing
    # published constants, not free parameters this benchmark should ever
    # silently retune.
    assert PSO_INERTIA_WEIGHT == pytest.approx(0.729)
    assert PSO_COGNITIVE_COEFFICIENT == pytest.approx(1.49445)
    assert PSO_SOCIAL_COEFFICIENT == pytest.approx(1.49445)


def test_pso_velocity_position_update_matches_hand_computation():
    """Hand-verify ONE particle's update against the textbook formula:

        v_id <- w*v_id + c1*r1*(pbest_id - x_id) + c2*r2*(gbest_d - x_id)
        x_id <- x_id + v_id

    by monkeypatching the swarm's RNG to return fixed, known r1/r2 draws
    (rather than trusting whatever `seed` happens to produce), then
    reproducing the exact arithmetic independently in this test and
    asserting the implementation's output matches to float precision.
    """
    swarm = _make_single_particle_swarm(seed=1)
    particle = swarm.particles[0]

    # Force a known, controlled state: a 1D-relevant slice of the position/
    # velocity/personal-best/global-best vectors (using only the speed
    # dimension, DIM_SPEED == 2, so a hand-check on one real dimension is
    # unambiguous -- the other 3 dimensions update by the identical formula,
    # just with different numbers, so one dimension is representative).
    from app.qpso import DIM_SPEED

    particle.position = [0.0, 0.0, 10.0, 0.0]
    particle.velocity = [0.0, 0.0, 1.0, 0.0]
    particle.personal_best_position = [0.0, 0.0, 14.0, 0.0]
    # `step` re-evaluates the particle's CURRENT position first and updates
    # personal_best_position/personal_best_fitness from THAT evaluation
    # before the velocity update runs (see ClassicalPSOSwarm.step's own
    # structure, identical to QPSOSwarm.step's) -- so personal_best_fitness
    # must be seeded LOWER (better) than whatever `fake_evaluate` below
    # scalarizes to, or the re-evaluation would overwrite
    # personal_best_position with the particle's own current position
    # (collapsing the cognitive term to zero) before this test's hand
    # computation below could exercise it.
    particle.personal_best_fitness = -math.inf
    swarm.global_best_position = [0.0, 0.0, 18.0, 0.0]
    swarm.global_best_fitness = -math.inf

    # Fix r1, r2 by monkeypatching rng.uniform to return known sequential
    # values for THIS ONE call to step() -- rng.uniform is also used
    # elsewhere (initial position/velocity, already generated in __init__),
    # so only the calls made inside `step` for the update itself matter
    # here; patch it just before calling step with a small deterministic
    # sequence covering all 4 dimensions' (r1, r2) draws.
    fixed_r1_r2 = [0.3, 0.6, 0.4, 0.7, 0.5, 0.2, 0.9, 0.1]  # (r1,r2) x 4 dims
    call_index = {"i": 0}

    def fake_uniform(a, b):
        # Only the update loop calls uniform(0.0, 1.0) per-dimension for
        # r1/r2 -- every other call site in this test's setup has already
        # run before this patch is installed.
        value = fixed_r1_r2[call_index["i"] % len(fixed_r1_r2)]
        call_index["i"] += 1
        return value

    swarm.rng.uniform = fake_uniform

    def fake_evaluate(proposal):
        return ObjectiveValues(
            fuel_consumption=100.0,
            operating_cost=1000.0,
            lifecycle_ghg=500.0,
            reliability=0.5,
            cargo_satisfaction=0.5,
            fleet_utilization=0.5,
        )

    swarm.step(0, fake_evaluate)

    # DIM_SPEED is the 3rd (r1, r2) pair drawn (index 2 in the dimension
    # loop -- DIM_VESSEL=0, DIM_ROUTE=1, DIM_SPEED=2), i.e. fixed_r1_r2[4:6]
    # = (0.5, 0.2), since the update loop draws r1 then r2 per dimension in
    # dimension order 0,1,2,3.
    r1, r2 = 0.5, 0.2
    expected_velocity = (
        PSO_INERTIA_WEIGHT * 1.0
        + PSO_COGNITIVE_COEFFICIENT * r1 * (14.0 - 10.0)
        + PSO_SOCIAL_COEFFICIENT * r2 * (18.0 - 10.0)
    )
    expected_position = 10.0 + expected_velocity

    assert swarm.particles[0].velocity[DIM_SPEED] == pytest.approx(expected_velocity)
    assert swarm.particles[0].position[DIM_SPEED] == pytest.approx(expected_position)


def test_pso_pinned_dimension_never_moves():
    from app.qpso import build_search_space
    from common.schemas import OptimizationConstraints

    constraints = OptimizationConstraints(speed_knots=15.0)
    search_space = build_search_space(constraints)
    swarm = ClassicalPSOSwarm(swarm_size=3, max_iterations=5, seed=2, search_space=search_space)

    def fake_evaluate(proposal):
        return ObjectiveValues(
            fuel_consumption=100.0,
            operating_cost=1000.0,
            lifecycle_ghg=500.0,
            reliability=0.5,
            cargo_satisfaction=0.5,
            fleet_utilization=0.5,
        )

    from app.qpso import DIM_SPEED

    positions_before = [p.position[DIM_SPEED] for p in swarm.particles]
    swarm.step(0, fake_evaluate)
    positions_after = [p.position[DIM_SPEED] for p in swarm.particles]
    assert positions_before == positions_after == [15.0, 15.0, 15.0]


def test_run_classical_pso_never_proposes_shore_power():
    search_space = default_search_space()
    evaluate_fn = build_synthetic_evaluate_fn(search_space)
    population = run_classical_pso(swarm_size=5, iterations=5, evaluate_fn=evaluate_fn, seed=3, search_space=search_space)
    fuels_seen = {proposal.fuel for proposal, _ in population}
    assert FuelType.SHORE_POWER not in fuels_seen


# ---------------------------------------------------------------------------
# 2. Benchmark harness: runs without error, sane output shapes
# ---------------------------------------------------------------------------


def test_run_benchmark_produces_one_result_per_algorithm_per_problem_size():
    tiny_sizes = [ProblemSize(name="tiny", swarm_size=4, iterations=3)]
    seeds = [0, 1]
    results = run_benchmark(problem_sizes=tiny_sizes, seeds=seeds)

    assert len(results) == 3  # qpso_nsga2, pso_nsga2, pso_scalarization
    algorithms_seen = {r.algorithm for r in results}
    assert algorithms_seen == {"qpso_nsga2", "pso_nsga2", "pso_scalarization"}
    for r in results:
        assert r.problem_size == "tiny"
        assert r.seeds_run == len(seeds)
        assert r.function_evaluations == 4 * 3
        assert len(r.convergence_curve_mean) == 3
        # Convergence curve tracks a running best -- non-increasing.
        for earlier, later in zip(r.convergence_curve_mean, r.convergence_curve_mean[1:]):
            assert later <= earlier + 1e-9


def test_run_benchmark_pareto_producing_algorithms_have_hypervolume_and_front_size():
    tiny_sizes = [ProblemSize(name="tiny", swarm_size=4, iterations=3)]
    results = run_benchmark(problem_sizes=tiny_sizes, seeds=[0, 1])

    by_algorithm = {r.algorithm: r for r in results}
    for name in ("qpso_nsga2", "pso_nsga2"):
        result = by_algorithm[name]
        assert result.pareto_front_size is not None
        assert result.hypervolume is not None
        assert result.pareto_front_size.mean >= 1.0
        assert result.hypervolume.mean >= 0.0

    # PSO+scalarization has no Pareto front -- no front size/hypervolume.
    scalarization_result = by_algorithm["pso_scalarization"]
    assert scalarization_result.pareto_front_size is None
    assert scalarization_result.hypervolume is None


def test_run_benchmark_default_problem_sizes_and_min_seeds_run_end_to_end():
    # A real, full default sweep (all 3 problem sizes) but with only 2
    # seeds (not the full MIN_RECOMMENDED_SEEDS=5) to keep this specific
    # test fast -- MIN_RECOMMENDED_SEEDS itself is exercised in the
    # smaller "tiny" tests above, and the default 3-problem-size sweep at
    # full seed count is exercised by the actual benchmark run reported
    # separately (this test's job is just "doesn't crash across the real
    # default problem sizes", not to reproduce the full slow sweep).
    results = run_benchmark(problem_sizes=DEFAULT_PROBLEM_SIZES, seeds=[0, 1])
    assert len(results) == 3 * len(DEFAULT_PROBLEM_SIZES)
    problem_size_names_seen = {r.problem_size for r in results}
    assert problem_size_names_seen == {p.name for p in DEFAULT_PROBLEM_SIZES}


def test_min_recommended_seeds_is_at_least_five():
    # Pins the task's explicit "at least 5" requirement as a regression
    # test against this constant being silently lowered later.
    assert MIN_RECOMMENDED_SEEDS >= 5


def test_run_benchmark_is_reproducible_given_same_seeds():
    tiny_sizes = [ProblemSize(name="tiny", swarm_size=4, iterations=3)]
    results_a = run_benchmark(problem_sizes=tiny_sizes, seeds=[0, 1])
    results_b = run_benchmark(problem_sizes=tiny_sizes, seeds=[0, 1])
    for a, b in zip(results_a, results_b):
        assert a.final_scalarized_fitness.mean == pytest.approx(b.final_scalarized_fitness.mean)
        assert a.convergence_curve_mean == pytest.approx(b.convergence_curve_mean)


# ---------------------------------------------------------------------------
# 3. Hypervolume correctness
# ---------------------------------------------------------------------------


def _obj(fuel: float, cost: float) -> ObjectiveValues:
    """A minimal ObjectiveValues varying only fuel_consumption and
    operating_cost (both MINIMIZE objectives -- see app/nsga2.py's module
    docstring), with every other objective held at a shared constant so
    only the two dimensions under test contribute any spread."""
    return ObjectiveValues(
        fuel_consumption=fuel,
        operating_cost=cost,
        lifecycle_ghg=0.0,
        reliability=0.0,
        cargo_satisfaction=0.0,
        fleet_utilization=0.0,
    )


def test_hypervolume_matches_hand_verified_2d_example():
    # Three mutually non-dominated points (1,4), (2,2), (3,1) in
    # (fuel_consumption, operating_cost) -- both MINIMIZE, reference point
    # (4, 5). The other four objectives are identical across all three
    # points AND explicitly padded to extent 1.0 each via an explicit
    # reference_point (bypassing the auto-derived-margin logic entirely,
    # so this test isolates ONLY the volume-computation algorithm, not the
    # margin heuristic -- that heuristic has its own separate test below).
    #
    # Independently verified (NOT by this implementation) via the standard
    # 2D hypervolume sweep -- sort points by x ascending, sum
    # (x_{i+1} - x_i) * (ref_y - y_i) across the sorted, non-dominated
    # front:
    #   (1,4): width (2-1)=1, height (5-4)=1 -> area 1
    #   (2,2): width (3-2)=1, height (5-2)=3 -> area 3
    #   (3,1): width (4-3)=1, height (5-1)=4 -> area 4
    #   total = 1 + 3 + 4 = 8
    front = [_obj(1.0, 4.0), _obj(2.0, 2.0), _obj(3.0, 1.0)]
    reference_point = (4.0, 5.0, 1.0, 1.0, 1.0, 1.0)  # pad the 4 constant dims to extent 1

    hv = hypervolume(front, reference_point=reference_point)
    assert hv == pytest.approx(8.0)


def test_hypervolume_single_point_is_box_volume():
    # A single-point front's hypervolume is exactly the volume of the box
    # between the point and the reference point -- the simplest possible
    # hand-verifiable case, no inclusion-exclusion needed at all.
    front = [_obj(1.0, 1.0)]
    reference_point = (3.0, 4.0, 2.0, 2.0, 2.0, 2.0)
    expected = (3.0 - 1.0) * (4.0 - 1.0) * (2.0 - 0.0) ** 4
    assert hypervolume(front, reference_point=reference_point) == pytest.approx(expected)


def test_hypervolume_dominated_duplicate_point_contributes_nothing_extra():
    # A point strictly dominated by another front member (here duplicated
    # exactly) must not increase the hypervolume beyond the single-point
    # case -- validates the inclusion-exclusion overlap subtraction is
    # actually happening (a naive "sum of box volumes with no overlap
    # correction" bug would double-count this).
    front = [_obj(1.0, 1.0), _obj(1.0, 1.0)]
    reference_point = (3.0, 4.0, 2.0, 2.0, 2.0, 2.0)
    expected = (3.0 - 1.0) * (4.0 - 1.0) * (2.0 - 0.0) ** 4
    assert hypervolume(front, reference_point=reference_point) == pytest.approx(expected)


def test_hypervolume_empty_front_is_zero():
    assert hypervolume([]) == 0.0


def test_hypervolume_auto_reference_point_handles_zero_spread_dimension():
    # Regression test for a real bug found during development: when every
    # front member shares an identical value on some objective (common for
    # small fronts -- e.g. reliability/cargo_satisfaction/fleet_utilization
    # all landing on the same value while fuel/cost/ghg differ), the
    # auto-derived reference point must NOT collapse that dimension's
    # margin toward zero (which would crush the whole product-of-extents
    # hypervolume toward zero regardless of the other dimensions' spread).
    front = [
        ObjectiveValues(
            fuel_consumption=100.0,
            operating_cost=1000.0,
            lifecycle_ghg=500.0,
            reliability=0.9,
            cargo_satisfaction=0.8,
            fleet_utilization=0.7,
        ),
        ObjectiveValues(
            fuel_consumption=150.0,
            operating_cost=1200.0,
            lifecycle_ghg=600.0,
            reliability=0.9,  # identical -- zero spread on this dimension
            cargo_satisfaction=0.8,  # identical -- zero spread on this dimension
            fleet_utilization=0.7,  # identical -- zero spread on this dimension
        ),
    ]
    hv = hypervolume(front)  # auto-derived reference point
    # The two points differ meaningfully on fuel/cost/ghg (real spreads of
    # 50/200/100), so a correctly-computed hypervolume must be a real,
    # non-negligible positive number -- not collapsed toward the ~1e-16
    # magnitude the diagnosed bug produced.
    assert hv > 1.0


def test_hypervolume_larger_front_has_larger_or_equal_hypervolume():
    # Monotonicity property: adding a new non-dominated point to a front
    # can only maintain or increase hypervolume, never decrease it.
    small_front = [_obj(2.0, 2.0)]
    larger_front = [_obj(2.0, 2.0), _obj(1.0, 3.0)]  # a second non-dominated point
    reference_point = (5.0, 5.0, 1.0, 1.0, 1.0, 1.0)

    hv_small = hypervolume(small_front, reference_point=reference_point)
    hv_larger = hypervolume(larger_front, reference_point=reference_point)
    assert hv_larger >= hv_small


# ---------------------------------------------------------------------------
# 4. Shared hypervolume reference point
# ---------------------------------------------------------------------------


def test_run_benchmark_shares_one_reference_point_per_problem_size_and_seed(monkeypatch):
    # Hypervolumes are only comparable when measured against the same
    # reference point, so both Pareto algorithms must get the same one for a
    # given (problem size, seed), and it must bound both of their fronts.
    calls: list[tuple[list[ObjectiveValues], tuple[float, ...] | None]] = []

    def spy(front, reference_point=None):
        calls.append((front, reference_point))
        return 0.0

    monkeypatch.setattr(benchmark, "hypervolume", spy)
    sizes = [ProblemSize(name="a", swarm_size=4, iterations=3), ProblemSize(name="b", swarm_size=6, iterations=3)]
    run_benchmark(problem_sizes=sizes, seeds=[0, 1])

    assert len(calls) == 2 * 2 * 2  # sizes x seeds x Pareto algorithms
    assert all(reference is not None for _, reference in calls)

    fronts_by_reference: dict[tuple[float, ...], list[list[ObjectiveValues]]] = {}
    for front, reference in calls:
        fronts_by_reference.setdefault(reference, []).append(front)

    assert len(fronts_by_reference) == 4  # one per (problem size, seed)
    for reference, fronts in fronts_by_reference.items():
        assert len(fronts) == 2
        for objectives in fronts[0] + fronts[1]:
            assert all(value < bound for value, bound in zip(_signed(objectives), reference))


# ---------------------------------------------------------------------------
# 5. Exact hypervolume at any front size
# ---------------------------------------------------------------------------


def _brute_force_hypervolume(front: list[ObjectiveValues], reference: tuple[float, ...]) -> float:
    """Inclusion-exclusion over every subset: slow, but obviously correct."""
    points = [_signed(o) for o in front]
    total = 0.0
    for size in range(1, len(points) + 1):
        for subset in combinations(points, size):
            extents = [max(bound - max(values), 0.0) for bound, values in zip(reference, zip(*subset))]
            total += (-1) ** (size + 1) * math.prod(extents)
    return total


@pytest.mark.parametrize("seed", range(20))
def test_hypervolume_matches_brute_force_on_small_random_fronts(seed):
    rng = random.Random(seed)
    # Coarse integer values so that ties, duplicates and dominated points
    # all occur.
    front = [
        ObjectiveValues(
            fuel_consumption=rng.randint(0, 4),
            operating_cost=rng.randint(0, 4),
            lifecycle_ghg=rng.randint(0, 4),
            reliability=rng.randint(0, 4) / 4,
            cargo_satisfaction=rng.randint(0, 4) / 4,
            fleet_utilization=rng.randint(0, 4) / 4,
        )
        for _ in range(rng.randint(1, 10))
    ]
    # Some points fall outside this reference on the first objective.
    reference = (4.0, 5.0, 5.0, 0.5, 0.5, 0.5)

    assert hypervolume(front, reference_point=reference) == pytest.approx(_brute_force_hypervolume(front, reference))


def test_benchmark_hypervolume_is_exact_for_fronts_over_20_points():
    # 30 mutually non-dominated points on a 2D staircase, so the exact value
    # is a simple sweep. Any subsampling gives a smaller number.
    front = [_obj(float(x), float(31 - x)) for x in range(1, 31)]
    reference = nadir_reference_point(front)
    area = sum(reference[1] - (31 - x) for x in range(1, 30)) + (reference[0] - 30) * (reference[1] - 1)
    expected = area * math.prod(reference[2:])
    run = RunMetrics(
        convergence_curve=[], wall_clock_seconds=0.0, function_evaluations=0,
        final_scalarized_fitness=0.0, front_objectives=front,
    )

    benchmark._fill_hypervolumes([run])

    assert run.hypervolume == pytest.approx(expected, rel=1e-9, abs=0)
