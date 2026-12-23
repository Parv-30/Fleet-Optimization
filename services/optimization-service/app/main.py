"""FastAPI REST layer for optimization-service (Phase 4).

Mirrors data-service's/prediction-service's/emissions-service's app/main.py
conventions. Exposes:

    GET  /health     -- readiness check
    POST /optimize   -- {iterations?, swarm_size?, seed?, constraints?} -> {"pareto_front": [...]}
    POST /benchmark  -- {thorough?, problem_sizes?, seeds?} -> per-algorithm, per-problem-size benchmark results

POST /optimize is expected to be SLOW: it runs a full QPSO + NSGA-II
optimization run, which means swarm_size * iterations RabbitMQ RPC round
trips to prediction-service, then the same number again to
emissions-service (see app/optimizer.py's module docstring). This is an
accepted tradeoff for a hackathon demo -- no background-job/polling
machinery is built for this phase, the request just blocks until the
whole run (and its Pareto-front extraction) completes.

POST /benchmark answers SIH problem statement 26138's explicit deliverable
to "benchmark the proposed quantum-inspired approach against conventional
prediction and optimization methods in terms of accuracy, convergence
speed, solution quality, and scalability" (see app/benchmark.py's module
docstring for the full methodology, the three algorithms compared, and
this endpoint's documented speed/thoroughness tradeoff below).
"""

from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.benchmark import (
    DEFAULT_PROBLEM_SIZES,
    MIN_RECOMMENDED_SEEDS,
    AlgorithmProblemSizeResult,
    ProblemSize,
    run_benchmark,
)
from app.optimizer import run_optimization
from app.qpso import InfeasibleConstraintsError
from common.schemas import OptimizationCandidate, OptimizationConstraints

app = FastAPI(title="Q-Fleet AI Optimization Service")


class OptimizeRequest(BaseModel):
    """Request body for POST /optimize. All fields optional with sensible
    defaults -- see app/optimizer.py's run_optimization for what they
    control. `constraints` (see common/schemas.py's OptimizationConstraints)
    is the real-voyage-input pipeline: every field on it is itself
    optional, defaulting to fully-open/unconstrained QPSO search exactly
    as before this field existed."""

    iterations: int = Field(default=30, ge=1, le=200, description="QPSO iterations")
    swarm_size: int = Field(default=20, ge=1, le=100, description="QPSO particle count")
    seed: int | None = Field(default=None, description="RNG seed for reproducibility")
    constraints: OptimizationConstraints | None = Field(
        default=None, description="Optional real-voyage input filters (vessel/route/cargo/speed/fuel/weather/deadline)"
    )


class OptimizeResponse(BaseModel):
    pareto_front: list[OptimizationCandidate]


@app.get("/health")
async def health() -> dict[str, object]:
    return {"status": "ok"}


@app.post("/optimize", response_model=OptimizeResponse)
async def optimize(request: OptimizeRequest) -> OptimizeResponse:
    # Blocking RPC round trips: run off the event loop so /health still answers.
    try:
        pareto_front = await run_in_threadpool(
            run_optimization,
            iterations=request.iterations,
            swarm_size=request.swarm_size,
            seed=request.seed,
            constraints=request.constraints,
        )
    except InfeasibleConstraintsError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return OptimizeResponse(pareto_front=pareto_front)


# --- POST /benchmark --------------------------------------------------------
#
# Speed/thoroughness tradeoff: a genuinely thorough benchmark (3 problem
# sizes x 3 algorithms x >=5 seeds, per app/benchmark.py's own
# MIN_RECOMMENDED_SEEDS/DEFAULT_PROBLEM_SIZES) means up to 45 full swarm
# runs, the largest of which (DEFAULT_PROBLEM_SIZES' "large" entry) is
# swarm_size=40 * iterations=60 = 2400 in-process evaluations each.
#
# CORRECTED TIMING (measured directly, not estimated): "large" alone takes
# ~70s per seed, "medium" ~10s per seed, "small" ~0.1s per seed -- NSGA-II's
# O(M*N^2) fast-non-dominated-sort dominates wall-clock time at these
# population sizes far more than the original "a few seconds" estimate in
# this comment's earlier revision assumed. At the previous
# _FAST_DEFAULT_MAX_SEEDS=3, the "fast" default path actually took ~240s
# end-to-end -- verified live to exceed both the gateway's 120s proxy
# timeout AND a 5-minute direct call, surfacing as a 502 on the dashboard's
# Report page. _FAST_DEFAULT_MAX_SEEDS=1 keeps every DEFAULT_PROBLEM_SIZES
# problem size (scalability is exactly the dimension a demo caller most
# wants to see) while bringing the default path down to ~80s -- still slow
# for a request/response endpoint, which is why it also now runs off the
# event loop (see `run_in_threadpool` below) and the gateway grants it a
# longer timeout than other proxied routes (see gateway/app/main.py). A
# single-seed run is NOT statistically robust (no variance estimate is
# possible from one sample) -- this is an explicit, documented tradeoff for
# interactive/demo use, not a methodologically sound comparison on its own.
# `thorough=True` opts into the full >=MIN_RECOMMENDED_SEEDS-seed sweep for
# a caller (e.g. an offline report-generation job) that can afford the
# extra wall-clock time and wants the minimum seed count this project
# considers methodologically legitimate for comparing stochastic
# optimization algorithms (see app/benchmark.py's module docstring).
_FAST_DEFAULT_MAX_SEEDS = 1


class BenchmarkRequest(BaseModel):
    """Request body for POST /benchmark. All fields optional -- see
    app/benchmark.py's run_benchmark for what they control, and this
    endpoint's own docstring/comment above for the thorough vs. fast-
    default tradeoff `thorough` selects between."""

    thorough: bool = Field(
        default=False,
        description=(
            "False (default): a faster sweep across all default problem sizes with fewer "
            "seeds, suitable for an interactive demo request. True: the full sweep using "
            "app/benchmark.py's MIN_RECOMMENDED_SEEDS (>=5) seeds per configuration, the "
            "minimum this project considers methodologically legitimate for comparing "
            "stochastic optimization algorithms -- slower, intended for offline/report use."
        ),
    )
    problem_sizes: list[str] | None = Field(
        default=None,
        description=(
            "Subset of DEFAULT_PROBLEM_SIZES names ('small', 'medium', 'large') to run; "
            "omit to run all of them."
        ),
    )
    seeds: list[int] | None = Field(
        default=None,
        description=(
            "Explicit RNG seeds to run each (algorithm, problem_size) configuration "
            "against. Overrides `thorough`'s seed-count selection when given."
        ),
    )


class BenchmarkResponse(BaseModel):
    results: list[AlgorithmProblemSizeResult]


def _resolve_problem_sizes(names: list[str] | None) -> list[ProblemSize]:
    if names is None:
        return DEFAULT_PROBLEM_SIZES
    by_name = {p.name: p for p in DEFAULT_PROBLEM_SIZES}
    return [by_name[name] for name in names if name in by_name]


@app.post("/benchmark", response_model=BenchmarkResponse)
async def benchmark(request: BenchmarkRequest) -> BenchmarkResponse:
    problem_sizes = _resolve_problem_sizes(request.problem_sizes)

    if request.seeds is not None:
        seeds = request.seeds
    elif request.thorough:
        seeds = list(range(MIN_RECOMMENDED_SEEDS))
    else:
        seeds = list(range(_FAST_DEFAULT_MAX_SEEDS))

    # run_benchmark is pure in-process CPU work (no RPC/await points inside
    # it -- see app/benchmark.py's "Why NOT RPC for the benchmark" docstring
    # section), so calling it directly inside this `async def` would block
    # uvicorn's single event loop for the run's full duration (tens of
    # seconds to several minutes -- see _FAST_DEFAULT_MAX_SEEDS's comment
    # above for measured timings), starving every other concurrent request
    # this service handles, including its own GET /health. Running it via
    # run_in_threadpool moves the blocking work onto FastAPI's worker
    # thread pool so the event loop stays responsive to other requests
    # while a benchmark run is in flight.
    results = await run_in_threadpool(run_benchmark, problem_sizes=problem_sizes, seeds=seeds)
    return BenchmarkResponse(results=results)
